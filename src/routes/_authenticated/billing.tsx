import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { logActivity } from "@/lib/activity-log";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScannerPanel } from "@/components/camera-scanner";
import { CameraIcon, Plus, Minus, Trash2, Search, Pause, Play, Printer, IndianRupee, Loader2, ShoppingCart, QrCode, Share2, Copy, MessageCircle, Download } from "lucide-react";
import { toast } from "sonner";
import { inr } from "@/lib/format";
import { generateReceipt, type ReceiptInput } from "@/lib/receipt";
import { saveBillFile, waNumber } from "@/lib/bill-folder";
import { useShopSettings, parseScaleBarcode } from "@/lib/shop-settings";
import { useStoreId, useActiveStore } from "@/lib/active-store";
import { makeClientUid, makeOfflineBillNo, queueSale, adjustCachedStock, syncOfflineSales, pendingCount } from "@/lib/offline-sales";
import QRCode from "qrcode";
import { VoiceSearch } from "@/components/voice-search";
import { BillingFavourites } from "@/components/billing-favourites";
import { cashTender } from "@/lib/cash-tender";
import { useCustomers } from "@/lib/customers";
import { creditAvailable } from "@/lib/credit-rules";
import { BillingCustomerLookup } from "@/components/billing-customer-lookup";
import { calculateBillTotals, toggleReturnQuantity } from "@/lib/workflow-rules";


export const Route = createFileRoute("/_authenticated/billing")({
  ssr: false,
  component: Billing,
  head: () => pageMeta("Billing — Bazaar POS", "Create customer bills, search by voice and collect payments."),
});

type Product = {
  id: string; barcode: string | null; name: string; brand: string | null;
  selling_price: number; mrp: number; tax_pct: number; stock_qty: number; unit: string;
  sold_by: string; price_per_kg: number; purchase_price: number; avg_cost?: number | null;
};

type CartLine = {
  product_id: string; name: string; unit_price: number; qty: number;
  tax_pct: number; discount: number; stock_qty: number;
  sold_by: string; unit: string; mrp: number; cost: number;
};

type HeldBill = {
  id: string; label: string; cart: unknown; customer_name: string | null;
  customer_phone: string | null; bill_discount: number | string; created_at: string;
};

const LOCAL_HELD_KEY = "bz_held_local";
function readLocalHeld(): HeldBill[] {
  try {
    const raw = localStorage.getItem(LOCAL_HELD_KEY);
    return raw ? (JSON.parse(raw) as HeldBill[]) : [];
  } catch { return []; }
}
function writeLocalHeld(list: HeldBill[]) {
  try { localStorage.setItem(LOCAL_HELD_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

const PAYMENT_MODES = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "upi", label: "UPI" },
  { value: "qr", label: "QR" },
  { value: "split", label: "Split" },
];



function Billing() {
  const qc = useQueryClient();
  const [scanOpen, setScanOpen] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [shareInfo, setShareInfo] = useState<ShareInfo | null>(null);
  const [search, setSearch] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [matchPick, setMatchPick] = useState<Product[] | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const discountRef = useRef<HTMLInputElement | null>(null);
  const lineQuantityRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastAddedLineRef = useRef<{ productId: string; unitPrice: number } | null>(null);
  const storeId = useStoreId();

  // Load products (cached for offline)
  const productsQ = useQuery({
    queryKey: ["billing-products", storeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id,barcode,name,brand,selling_price,mrp,tax_pct,stock_qty,unit,is_active,sold_by,price_per_kg,purchase_price,avg_cost")
        .eq("store_id", storeId)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      const list = (data ?? []) as unknown as Product[];
      try { localStorage.setItem(`bz_products_${storeId}`, JSON.stringify(list)); } catch { /* ignore */ }
      return list;
    },
    initialData: () => {
      try {
        const raw = localStorage.getItem(`bz_products_${storeId}`);
        return raw ? (JSON.parse(raw) as Product[]) : undefined;
      } catch { return undefined; }
    },
    staleTime: 30_000,
  });

  const products = productsQ.data ?? [];

  // Held bills (falls back to this device's local store when offline)
  const heldQ = useQuery({
    queryKey: ["held-bills", storeId],
    queryFn: async () => {
      const local = readLocalHeld();
      try {
        const { data, error } = await supabase
          .from("held_bills")
          .select("id,label,cart,customer_name,customer_phone,bill_discount,created_at")
          .eq("store_id", storeId)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return [...local, ...(data ?? [])];
      } catch {
        return local;
      }
    },
  });


  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.brand?.toLowerCase().includes(q) ?? false) ||
      (p.barcode?.toLowerCase().includes(q) ?? false),
    ).slice(0, 8);
  }, [products, search]);

  const totals = useMemo(() => {
    return calculateBillTotals(cart, billDiscount);
  }, [cart, billDiscount]);

  const addProduct = (p: Product, qty = 1, unitPriceOverride?: number) => {
    const isWeight = p.sold_by === "weight";
    const unit_price = unitPriceOverride ?? (isWeight ? Number(p.price_per_kg) : Number(p.selling_price));
    lastAddedLineRef.current = { productId: p.id, unitPrice: unit_price };
    setCart((c) => {
      const i = c.findIndex((l) => l.product_id === p.id && l.unit_price === unit_price);
      if (i >= 0 && !isWeight) {
        const next = [...c];
        next[i] = { ...next[i], qty: next[i].qty + qty };
        return next;
      }
      return [
        ...c,
        {
          product_id: p.id, name: p.name, unit_price,
          qty, tax_pct: Number(p.tax_pct), discount: 0, stock_qty: Number(p.stock_qty),
          sold_by: p.sold_by, unit: isWeight ? "kg" : p.unit, mrp: Number(p.mrp || 0),
          cost: Number(p.avg_cost || p.purchase_price || 0),
        },
      ];
    });
  };

  const handleScan = (code: string) => {
    // 1) Try scale-embedded EAN-13 (price/weight label)
    const scale = parseScaleBarcode(code);
    if (scale) {
      const matches = products.filter((x) => x.barcode === scale.prefix || x.barcode?.startsWith(scale.prefix));
      if (matches.length > 1) {
        setMatchPick(matches);
        setMatchPickScale(scale.value);
        return;
      }
      const p = matches[0];
      if (p) {
        if (p.sold_by === "weight") {
          const kg = scale.value / 1000;
          addProduct(p, kg);
          toast.success(`Added ${p.name} (${kg.toFixed(3)} kg)`);
        } else {
          const amount = scale.value / 100;
          addProduct(p, 1, amount);
          toast.success(`Added ${p.name} at ${inr(amount)}`);
        }
        return;
      }
    }
    // 2) Exact barcode match — same barcode can exist on multiple rows (different MRP/price)
    const matches = products.filter((x) => x.barcode === code);
    if (matches.length === 0) { toast.error(`No product for ${code}`); return; }
    if (matches.length > 1) { setMatchPick(matches); setMatchPickScale(null); return; }
    addProduct(matches[0]);
    toast.success(`Added ${matches[0].name}`);
  };

  const updateLine = (i: number, patch: Partial<CartLine>) => {
    setCart((c) => c.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  };
  const removeLine = (i: number) => setCart((c) => c.filter((_, idx) => idx !== i));
  const clearCart = () => { setCart([]); setBillDiscount(0); setCustomerName(""); setCustomerPhone(""); };

  // Hold bill (works offline — stored on this device)
  const holdBill = async () => {
    if (cart.length === 0) return;
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user.id;
    if (!uid) return;
    const label = customerName || `Bill ${new Date().toLocaleTimeString()}`;
    const { error } = await supabase.from("held_bills").insert({
      store_id: storeId,
      cashier_id: uid,
      label,
      cart: cart as unknown as never,
      customer_name: customerName || null,
      customer_phone: customerPhone || null,
      bill_discount: billDiscount,
    });
    if (error) {
      writeLocalHeld([
        {
          id: `local-${Date.now()}`, label: `${label} (offline)`, cart,
          customer_name: customerName || null, customer_phone: customerPhone || null,
          bill_discount: billDiscount, created_at: new Date().toISOString(),
        },
        ...readLocalHeld(),
      ]);
      toast.success("Bill held on this device");
    } else {
      toast.success("Bill held");
    }
    clearCart();
    qc.invalidateQueries({ queryKey: ["held-bills"] });
  };

  const recallBill = async (id: string) => {
    const held = (heldQ.data as HeldBill[] | undefined)?.find((h) => h.id === id);
    if (!held) return;
    setCart(held.cart as unknown as CartLine[]);
    setCustomerName(held.customer_name ?? "");
    setCustomerPhone(held.customer_phone ?? "");
    setBillDiscount(Number(held.bill_discount ?? 0));
    if (id.startsWith("local-")) writeLocalHeld(readLocalHeld().filter((h) => h.id !== id));
    else await supabase.from("held_bills").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["held-bills"] });
    setRecallOpen(false);
    toast.success("Bill recalled");
  };


  // Offline bill queue — auto-sync when connectivity returns
  const [pending, setPending] = useState(0);
  const [matchPickScale, setMatchPickScale] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setPending(pendingCount());
    refresh();
    const run = async () => {
      const n = await syncOfflineSales();
      if (n > 0) {
        toast.success(`${n} offline bill(s) synced`);
        qc.invalidateQueries({ queryKey: ["billing-products"] });
      }
      refresh();
    };
    run();
    window.addEventListener("online", run);
    const iv = setInterval(run, 60_000);
    return () => { window.removeEventListener("online", run); clearInterval(iv); };
  }, [qc]);

  // Counter shortcuts: F1 search, F2 quantity, F4 hold, F5 recall, F8 discount, F9 cash.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === "F2") {
        e.preventDefault();
        const last = lastAddedLineRef.current;
        if (!last) return;
        const index = cart.findIndex((line) => line.product_id === last.productId && line.unit_price === last.unitPrice);
        lineQuantityRefs.current[index]?.focus();
        lineQuantityRefs.current[index]?.select();
      }
      else if (e.key === "F4") { e.preventDefault(); holdBill(); }
      else if (e.key === "F5") { e.preventDefault(); setRecallOpen(true); }
      else if (e.key === "F8") { e.preventDefault(); discountRef.current?.focus(); discountRef.current?.select(); }
      else if (e.key === "F9") { e.preventDefault(); if (cart.length) setPaymentOpen(true); }
      else if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault(); searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart, holdBill]);

  return (
    <div className="h-[calc(100vh-3.5rem)] lg:h-screen flex flex-col">
      <div className="px-4 lg:px-6 py-3 border-b bg-surface flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <ShoppingCart className="size-5 text-primary" /> Billing
          </div>
          <div className="text-xs text-muted-foreground">F1 search · F2 quantity · F4 hold · F5 recall · F8 discount · F9 pay · Enter print</div>
        </div>
        <div className="flex gap-2 items-center">
          {pending > 0 && (
            <button
              onClick={async () => { const n = await syncOfflineSales(); setPending(pendingCount()); toast[n ? "success" : "info"](n ? `${n} bill(s) synced` : "Still offline"); }}
              className="text-xs px-2.5 py-1.5 rounded-md bg-warning/15 text-warning font-medium"
            >
              {pending} bill(s) pending sync
            </button>
          )}
          <Button variant="outline" onClick={() => setRecallOpen(true)}>
            <Play className="size-4" /> Recall {heldQ.data?.length ? `(${heldQ.data.length})` : ""}
          </Button>
          <Button variant="outline" onClick={holdBill} disabled={!cart.length}>
            <Pause className="size-4" /> Hold
          </Button>
        </div>
      </div>


      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] min-h-0 min-w-0">
        {/* Left: search + cart */}
        <div className="flex flex-col min-h-0 min-w-0 border-r">
          <div className="p-4 border-b space-y-3 bg-background">
            <div className="flex gap-2 flex-wrap">
              <div className="relative flex-1 min-w-0 basis-full sm:basis-auto">
                <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setHighlight(0); }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      if (!searchResults.length) return;
                      e.preventDefault();
                      setHighlight((h) => {
                        const n = searchResults.length;
                        return e.key === "ArrowDown" ? (h + 1) % n : (h - 1 + n) % n;
                      });
                      return;
                    }
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    const code = search.trim();
                    if (!code) return;
                    const exactCount = products.filter((x) => x.barcode && x.barcode === code).length;
                    if (exactCount > 0 || parseScaleBarcode(code)) {
                      handleScan(code);
                    } else if (searchResults.length) {
                      const p = searchResults[Math.min(highlight, searchResults.length - 1)];
                      addProduct(p);
                      toast.success(`Added ${p.name}`);
                    } else {
                      toast.error("No matching product");
                      return;
                    }
                    setSearch("");
                    setHighlight(0);
                  }}
                  placeholder="Scan or search — ↑↓ select, Enter to add"
                  className="h-11 pl-9"
                  autoFocus
                />
              </div>
              <VoiceSearch onResult={(text) => { setSearch(text); setHighlight(0); searchRef.current?.focus(); }} />
              <Button onClick={() => setScanOpen(true)} className="h-11">
                <CameraIcon className="size-4" /> Scan
              </Button>
            </div>
            {search && (
              <div className="rounded-md border bg-card max-h-64 overflow-auto">
                {searchResults.length === 0 ? (
                  <div className="p-3 text-sm text-muted-foreground">No matches.</div>
                ) : (
                  searchResults.map((p, idx) => (
                    <button
                      key={p.id}
                      onMouseEnter={() => setHighlight(idx)}
                      onClick={() => { addProduct(p); setSearch(""); setHighlight(0); searchRef.current?.focus(); }}
                      className={`w-full px-3 py-2 flex items-center justify-between text-left text-sm border-b last:border-0 ${
                        idx === highlight ? "bg-accent" : "hover:bg-accent/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {p.brand ?? "—"} · stock {Number(p.stock_qty)} {p.unit}
                        </div>
                      </div>
                      <div className="font-semibold tabular-nums">{inr(p.selling_price)}</div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <BillingFavourites products={products} onAdd={addProduct} />
          <div className="flex-1 overflow-auto p-4">
            {cart.length === 0 ? (
              <div className="h-full grid place-items-center text-center text-muted-foreground">
                <div>
                  <ShoppingCart className="size-12 mx-auto mb-3 opacity-30" />
                  <div className="font-medium">Cart is empty</div>
                  <div className="text-sm">Scan a barcode or search a product to begin.</div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((l, i) => (
                  <Card key={i} className="p-3">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{l.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {inr(l.unit_price)}{l.sold_by === "weight" ? "/kg" : ""} {l.tax_pct > 0 ? `· GST ${l.tax_pct}%` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="outline" className="size-8" onClick={() => updateLine(i, { qty: Math.max(l.sold_by === "weight" ? 0.001 : 1, l.qty - (l.sold_by === "weight" ? 0.1 : 1)) })}>
                          <Minus className="size-3" />
                        </Button>
                        <div className="relative">
                          <Input
                            ref={(element) => { lineQuantityRefs.current[i] = element; }}
                            type="number" min={l.qty < 0 ? "-999999" : "0"} step={l.sold_by === "weight" ? 0.001 : 1} value={Math.abs(l.qty)}
                            onChange={(e) => updateLine(i, { qty: (l.qty < 0 ? -1 : 1) * Math.max(0, Number(e.target.value) || 0) })}
                            className="w-20 h-8 text-center pr-6"
                          />
                          {l.sold_by === "weight" && <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">kg</span>}
                        </div>
                        <Button size="icon" variant="outline" className="size-8" onClick={() => updateLine(i, { qty: l.qty + (l.qty < 0 ? -1 : 1) * (l.sold_by === "weight" ? 0.1 : 1) })}>
                          <Plus className="size-3" />
                        </Button>
                      </div>
                      <div className="w-24 text-right">
                        <div className="font-semibold tabular-nums">{inr(l.unit_price * l.qty - (l.qty < 0 ? 0 : l.discount))}</div>
                        <Input
                          type="number" min={0} value={l.qty < 0 ? "" : l.discount || ""} disabled={l.qty < 0}
                          onChange={(e) => updateLine(i, { discount: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="disc"
                          className="h-7 text-xs text-right mt-1"
                        />
                      </div>
                      <Button type="button" size="sm" variant={l.qty < 0 ? "destructive" : "outline"} className="h-8 px-2" aria-pressed={l.qty < 0} onClick={() => updateLine(i, { qty: toggleReturnQuantity(l.qty), discount: 0 })}>
                        {l.qty < 0 ? "Return" : "Customer return"}
                      </Button>
                      <Button size="icon" variant="ghost" className="size-8 text-destructive" onClick={() => removeLine(i)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: summary */}
        <aside className="flex flex-col bg-surface">
          <div className="p-4 border-b space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Customer</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Name (optional)" className="h-9" />
              </div>
              <div>
                <Label className="text-xs">Phone</Label>
                <Input value={customerPhone} inputMode="tel" aria-label="Customer phone" onChange={(e) => setCustomerPhone(e.target.value)} placeholder="10-digit mobile" className="h-9" />
              </div>
            </div>
            <BillingCustomerLookup phone={customerPhone} name={customerName} onName={setCustomerName} />
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-2 text-sm">
            <Row label="Subtotal" value={inr(totals.subtotal)} />
            <Row label="Item discount" value={`- ${inr(totals.lineDisc)}`} muted />
            <Row label="GST" value={inr(totals.taxTotal)} muted />
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Bill discount (₹)</Label>
              <Input
                ref={discountRef}
                type="number" min={0} value={billDiscount || ""}
                onChange={(e) => setBillDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-28 h-9 text-right"
              />
            </div>
          </div>

          <div className="p-4 border-t space-y-3 bg-background">
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">Grand total</div>
              <div className="text-3xl font-semibold tabular-nums">{inr(totals.grand)}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={clearCart} disabled={!cart.length}>Clear</Button>
              <Button className="h-11 text-base" disabled={!cart.length} onClick={() => setPaymentOpen(true)}>
                <IndianRupee className="size-4" /> Pay
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {/* Scanner */}
      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Scan barcode</DialogTitle></DialogHeader>
          <ScannerPanel
            active={scanOpen}
            continuous
            onCameraError={() => setScanOpen(false)}
            onScan={(code) => handleScan(code)}
          />
          <DialogFooter><Button variant="outline" onClick={() => setScanOpen(false)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recall */}
      <Dialog open={recallOpen} onOpenChange={setRecallOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Recall held bills</DialogTitle></DialogHeader>
          {!heldQ.data?.length ? (
            <div className="py-8 text-center text-muted-foreground text-sm">No held bills.</div>
          ) : (
            <div className="divide-y max-h-96 overflow-auto -mx-6">
              {(heldQ.data as HeldBill[]).map((h) => {
                const lines = (h.cart as unknown as CartLine[]) ?? [];
                const total = lines.reduce((s, l) => s + l.unit_price * l.qty - l.discount, 0);
                return (
                  <button key={h.id} onClick={() => recallBill(h.id)} className="w-full px-6 py-3 text-left hover:bg-accent flex items-center justify-between">
                    <div>
                      <div className="font-medium">{h.label}</div>
                      <div className="text-xs text-muted-foreground">{lines.length} items · {new Date(h.created_at).toLocaleTimeString()}</div>
                    </div>
                    <div className="font-semibold tabular-nums">{inr(total)}</div>
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment */}
      <PaymentDialog
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        totals={totals}
        cart={cart}
        customerName={customerName}
        customerPhone={customerPhone}
        onCompleted={(billNo, phone, total, receipt, action) => {
          if (action === "print") void generateReceipt(receipt, "print");
          if (action !== "none") setShareInfo({ billNo, phone, total, receipt, autoPrinted: action === "print" });
          clearCart();
          qc.invalidateQueries({ queryKey: ["billing-products"] });
        }}
      />
      <ShareBillDialog info={shareInfo} onClose={() => setShareInfo(null)} />

      {/* Multiple products share this barcode — pick one */}
      <Dialog open={!!matchPick} onOpenChange={(v) => { if (!v) { setMatchPick(null); setMatchPickScale(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Select product</DialogTitle></DialogHeader>
          <DialogDescription>This barcode matches {matchPick?.length ?? 0} products — choose the right one.</DialogDescription>
          <div className="divide-y max-h-96 overflow-auto -mx-6">
            {matchPick?.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  if (matchPickScale != null && p.sold_by === "weight") {
                    const kg = matchPickScale / 1000; addProduct(p, kg); toast.success(`Added ${p.name} (${kg.toFixed(3)} kg)`);
                  } else if (matchPickScale != null) {
                    const amount = matchPickScale / 100; addProduct(p, 1, amount); toast.success(`Added ${p.name} at ${inr(amount)}`);
                  } else { addProduct(p); toast.success(`Added ${p.name}`); }
                  setMatchPick(null); setMatchPickScale(null);
                }}
                className="w-full px-6 py-3 text-left hover:bg-accent flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.brand ?? "—"} · MRP {inr(Number(p.mrp || 0))} · stock {Number(p.stock_qty)} {p.unit}
                  </div>
                </div>
                <div className="font-semibold tabular-nums">{inr(p.sold_by === "weight" ? Number(p.price_per_kg) : Number(p.selling_price))}</div>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${muted ? "text-muted-foreground" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function PaymentDialog({
  open, onClose, totals, cart, customerName, customerPhone, onCompleted,
}: {
  open: boolean; onClose: () => void;
  totals: { subtotal: number; lineDisc: number; taxTotal: number; billDisc: number; grand: number };
  cart: CartLine[]; customerName: string; customerPhone: string;
  onCompleted: (billNo: string, phone: string, total: number, receipt: ReceiptInput, action: CompleteAction) => void;
}) {
  const { data: shopBase } = useShopSettings();
  const { storeId, store } = useActiveStore();
  const qc = useQueryClient();
  // Store-level identity overrides the organization defaults on receipts and UPI QR
  const { data: customers } = useCustomers();
  const creditKey = (customerPhone || customerName || "Walk-in").toLowerCase();
  const creditCustomer = customers?.find((c) => (c.phone || c.name).toLowerCase() === creditKey)
    ?? (customerPhone.replace(/\D/g, "").length === 10 ? customers?.find((c) => (c.phone ?? "").replace(/\D/g, "").slice(-10) === customerPhone.replace(/\D/g, "")) : undefined);
  const creditBalance = useQuery({
    queryKey: ["billing-credit", storeId, creditKey],
    enabled: open && Boolean(creditCustomer?.credit_limit != null),
    queryFn: async () => {
      const [sales, collections] = await Promise.all([
        supabase.from("sales").select("customer_phone,customer_name,credit_amount").eq("store_id", storeId).gt("credit_amount", 0),
        supabase.from("credit_collections").select("amount").eq("store_id", storeId).eq("customer_key", creditKey),
      ]);
      if (sales.error) throw sales.error;
      if (collections.error) throw collections.error;
      const used = (sales.data ?? []).filter((s) => (s.customer_phone || s.customer_name || "Walk-in").toLowerCase() === creditKey).reduce((s, r) => s + Number(r.credit_amount), 0);
      return Math.max(0, used - (collections.data ?? []).reduce((s, r) => s + Number(r.amount), 0));
    },
    staleTime: 0,
  });
  const shop = shopBase || store
    ? {
        shop_name: store?.name || shopBase?.shop_name || "",
        phone: store?.phone ?? shopBase?.phone ?? null,
        address: store?.address ?? shopBase?.address ?? null,
        gst_number: store?.gst_number ?? shopBase?.gst_number ?? null,
        upi_id: store?.upi_id || shopBase?.upi_id || null,
        receipt_footer: shopBase?.receipt_footer ?? null,
      }
    : null;
  const [mode, setMode] = useState("cash");
  const [paid, setPaid] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [upiQr, setUpiQr] = useState<string | null>(null);
  // Split / credit
  const [sCash, setSCash] = useState(""); const [sCard, setSCard] = useState("");
  const [sUpi, setSUpi] = useState(""); const [sCredit, setSCredit] = useState("");
  // Loyalty
  const loyaltyOn = !!shopBase?.loyalty_enabled;
  const earnPer = Number(shopBase?.loyalty_earn_per ?? 100) || 100;
  const pointValue = Number(shopBase?.loyalty_point_value ?? 0.1) || 0.1;
  const phoneKey = customerPhone.trim();
  const member = useQuery({
    enabled: open && loyaltyOn && phoneKey.length >= 10,
    queryKey: ["loyalty-member", storeId, phoneKey],
    queryFn: async () => {
      const { data } = await supabase.from("customers").select("id,name,loyalty_enabled,loyalty_points")
        .eq("store_id", storeId).eq("phone", phoneKey).maybeSingle();
      return data && data.loyalty_enabled ? { id: data.id, points: Number(data.loyalty_points) || 0 } : null;
    },
  });
  const [redeemPts, setRedeemPts] = useState("");
  const printOnEnter = useRef<(() => void) | null>(null);
  const maxRedeem = member.data ? Math.min(member.data.points, Math.floor(totals.grand / pointValue)) : 0;
  const redeem = Math.max(0, Math.min(Math.floor(Number(redeemPts) || 0), maxRedeem));
  const loyaltyDiscount = Math.round(redeem * pointValue * 100) / 100;
  const due = Math.round((totals.grand - loyaltyDiscount) * 100) / 100;
  const earned = member.data ? Math.floor(due / earnPer) : 0;

  useEffect(() => {
    if (!open) {
      setMode("cash"); setPaid(""); setUpiQr(null);
      setSCash(""); setSCard(""); setSUpi(""); setSCredit(""); setRedeemPts("");
    } else setPaid(due.toFixed(2));
  }, [open, due]);

  useEffect(() => {
    if (mode === "upi" || mode === "qr" || mode === "split") {
      const pa = shop?.upi_id || "merchant@upi";
      const pn = encodeURIComponent(shop?.shop_name || "Supermarket");
      const amt = mode === "split" ? Number(sUpi || 0) : due;
      if (amt <= 0) { setUpiQr(null); return; }
      const upi = `upi://pay?pa=${pa}&pn=${pn}&am=${amt.toFixed(2)}&cu=INR&tn=Bill`;
      QRCode.toDataURL(upi, { width: 220, margin: 1 }).then(setUpiQr).catch(() => setUpiQr(null));
    } else setUpiQr(null);
  }, [mode, due, sUpi, shop?.upi_id, shop?.shop_name]);

  const splitCash = Number(sCash) || 0, splitCard = Number(sCard) || 0;
  const splitUpi = Number(sUpi) || 0, splitCredit = Number(sCredit) || 0;
  const splitPaid = splitCash + splitCard + splitUpi;
  const splitCovered = splitPaid + splitCredit;
  const splitRemaining = Math.round((due - splitCovered) * 100) / 100;
  const availableCredit = creditAvailable(creditCustomer?.credit_limit ?? null, creditBalance.data ?? 0);
  const creditBlocked = mode === "split" && splitCredit > 0 && availableCredit !== null && (creditBalance.isLoading || Boolean(creditBalance.error) || splitCredit > availableCredit + 0.01);

  const paidNum = Number(paid) || 0;
  const change = mode === "split"
    ? Math.max(0, splitCovered - due)
    : Math.max(0, paidNum - due);
  const insufficient = mode === "split"
    ? splitRemaining > 0.01 || (splitCredit > 0 && !customerName.trim() && !customerPhone.trim())
    : mode === "cash" && paidNum < due;

  const complete = async (action: CompleteAction) => {
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const uid = sess.session?.user.id;
      if (!uid) throw new Error("Not signed in");
      let billerName = "";
      try {
        const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle();
        billerName = (prof?.full_name || (sess.session?.user.user_metadata?.full_name as string) || sess.session?.user.email || "").trim().split(/[\s@]+/)[0] ?? "";
      } catch { /* offline — skip */ }

      const split = mode === "split"
        ? { amount_cash: splitCash, amount_card: splitCard, amount_upi: splitUpi, amount_other: 0, credit_amount: splitCredit, paid_amount: splitPaid }
        : {
            amount_cash: mode === "cash" ? Math.min(paidNum, due) : 0,
            amount_card: mode === "card" ? due : 0,
            amount_upi: mode === "upi" || mode === "qr" ? due : 0,
            amount_other: 0,
            credit_amount: 0,
            paid_amount: paidNum,
          };

      const saleBase = {
        store_id: storeId,
        cashier_id: uid,
        customer_name: customerName || null,
        customer_phone: customerPhone || null,
        subtotal: totals.subtotal,
        tax_total: totals.taxTotal,
        line_discount: totals.lineDisc,
        bill_discount: totals.billDisc,
        grand_total: due,
        payment_mode: mode,
        change_amount: change,
        status: mode === "split" && splitCredit > 0 ? "credit" : "completed",
        points_earned: earned,
        points_redeemed: redeem,
        loyalty_discount: loyaltyDiscount,
        ...split,
      };
      const itemRows = cart.map((l) => ({
        product_id: l.product_id,
        name: l.name,
        qty: l.qty,
        unit_price: l.unit_price,
        tax_pct: l.tax_pct,
        line_discount: l.discount,
        line_total: l.unit_price * l.qty - l.discount,
        cost_at_sale: l.cost ?? 0,
      }));

      let bill_no = "";
      let saleId: string | null = null;
      let created_at = new Date().toISOString();
      let offline = typeof navigator !== "undefined" && !navigator.onLine;
      if (creditBlocked) throw new Error("Customer credit limit exceeded or credit balance unavailable");
      if (offline && split.credit_amount > 0 && creditCustomer?.credit_limit != null) throw new Error("Reconnect to record credit for a customer with a credit limit");

      if (!offline) {
        try {
          const { data: billNoRes, error: billErr } = await supabase.rpc("next_bill_no");
          if (billErr) throw billErr;
          bill_no = billNoRes as unknown as string;
          const { data: saleRow, error: saleErr } = await supabase
            .from("sales")
            .insert({ bill_no, client_uid: makeClientUid(), ...saleBase } as never)
            .select("id,created_at")
            .single();
          if (saleErr) throw saleErr;
          created_at = saleRow.created_at;
          saleId = saleRow.id;
          const { error: itemsErr } = await supabase
            .from("sale_items")
            .insert(itemRows.map((i) => ({ ...i, sale_id: saleRow.id })) as never);
          if (itemsErr) throw itemsErr;
        } catch (error) {
          if (saleId || split.credit_amount > 0) throw error;
          offline = true;
        }
      }

      if (offline) {
        bill_no = makeOfflineBillNo();
        queueSale({
          client_uid: makeClientUid(),
          bill_no, created_at, ...saleBase, items: itemRows,
        });
        adjustCachedStock(itemRows, storeId);
        toast.warning(`Saved offline as ${bill_no} — will sync automatically`);
      }

      // Loyalty points (online only)
      let loyaltyBalance: number | undefined;
      if (!offline && member.data && (earned > 0 || redeem > 0)) {
        try {
          const rows = [
            ...(redeem > 0 ? [{ customer_id: member.data.id, sale_id: saleId, store_id: storeId, kind: "redeem", points: redeem, created_by: uid }] : []),
            ...(earned > 0 ? [{ customer_id: member.data.id, sale_id: saleId, store_id: storeId, kind: "earn", points: earned, created_by: uid }] : []),
          ];
          await supabase.from("loyalty_transactions").insert(rows);
          loyaltyBalance = Math.max(0, member.data.points - redeem) + earned;
          qc.invalidateQueries({ queryKey: ["loyalty-member"] });
          qc.invalidateQueries({ queryKey: ["customers"] });
          qc.invalidateQueries({ queryKey: ["loyalty-history"] });
        } catch { /* non-blocking */ }
      }

      const invoice_url = !offline && typeof window !== "undefined" ? `${window.location.origin}/i/${bill_no}` : undefined;
      const receipt: ReceiptInput = {
        bill_no, created_at,
        cashier_name: billerName || undefined,
        customer_name: customerName, customer_phone: customerPhone,
        payment_mode: mode === "split"
          ? `Split (cash ${splitCash} / card ${splitCard} / upi ${splitUpi}${splitCredit ? ` / credit ${splitCredit}` : ""})`
          : mode,
        paid_amount: mode === "split" ? splitPaid : paidNum,
        change_amount: change,
        items: cart.map((l) => ({
          name: l.name + (l.sold_by === "weight" ? ` (${l.qty.toFixed(3)}kg)` : ""),
          qty: l.qty, unit_price: l.unit_price, tax_pct: l.tax_pct,
          line_discount: l.discount, line_total: l.unit_price * l.qty - l.discount, mrp: l.mrp,
        })),
        subtotal: totals.subtotal, taxTotal: totals.taxTotal,
        lineDiscount: totals.lineDisc, billDisc: totals.billDisc, grand: due,
        invoice_url,
        shop: shop ? {
          shop_name: shop.shop_name, phone: shop.phone, address: shop.address,
          gst_number: shop.gst_number, upi_id: shop.upi_id, receipt_footer: shop.receipt_footer,
        } : undefined,
        loyalty: member.data ? { earned, redeemed: redeem, discount: loyaltyDiscount, balance: loyaltyBalance } : null,
      };

      // Persist customer details to the directory (store-scoped, de-duped by phone)
      if (!offline && (customerName.trim() || customerPhone.trim())) {
        try {
          const phone = customerPhone.trim();
          const name = customerName.trim() || (phone.replace(/\D/g, "").length === 10 ? `Customer ${phone.replace(/\D/g, "").slice(-4)}` : phone);
          if (creditCustomer?.id) {
            if (customerName.trim() && customerName.trim() !== creditCustomer.name) {
              await supabase.from("customers").update({ name }).eq("id", creditCustomer.id).eq("store_id", storeId);
            }
          } else {
            await supabase.from("customers").insert({ store_id: storeId, name, phone: phone || null });
          }
        } catch { /* non-blocking */ }
      }

      void logActivity("billing", offline ? "sale-offline" : "sale", `Bill ${bill_no} — ${cart.length} item(s), total ${due.toFixed(2)} (${mode})`, { entityId: bill_no, details: { total: due, items: cart.length, payment_mode: mode, customer: customerName || null, offline } });
      if (!offline) toast.success(`Bill ${bill_no} completed`);
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["billing-credit"] });
      qc.invalidateQueries({ queryKey: ["credit-sales"] });
      qc.invalidateQueries({ queryKey: ["customer-account"] });
      onCompleted(bill_no, customerPhone, due, receipt, action);
      onClose();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to complete");
    } finally {
      setLoading(false);
    }
  };

  printOnEnter.current = () => { void complete("print"); };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !loading && onClose()}>
      <DialogContent className="max-w-md" onKeyDown={(event) => {
        if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement) && !event.defaultPrevented) {
          event.preventDefault(); printOnEnter.current?.();
        }
      }}>
        <DialogHeader>
          <DialogTitle>Collect payment</DialogTitle>
          <DialogDescription>Total due <span className="font-semibold text-foreground">{inr(due)}</span></DialogDescription>
        </DialogHeader>

        <Tabs value={mode} onValueChange={setMode}>
          <TabsList className="grid grid-cols-5 w-full">
            {PAYMENT_MODES.map((m) => <TabsTrigger key={m.value} value={m.value}>{m.label}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="cash" className="space-y-3 pt-4">
            <div>
              <Label>Cash received</Label>
              <Input aria-label="Cash received" type="number" value={paid} onChange={(e) => setPaid(e.target.value)} className="h-11 text-lg" />
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button type="button" variant="outline" size="sm" onClick={() => setPaid(due.toFixed(2))}>Exact</Button>
              {[100, 200, 500].map((value) => <Button key={value} type="button" variant="outline" size="sm" onClick={() => setPaid(cashTender(due, paidNum, value).toFixed(2))}>+Rs.{value}</Button>)}
              <Button type="button" variant="outline" size="sm" onClick={() => setPaid("2000.00")}>Rs.2000</Button>
            </div>
            <div className="flex justify-between rounded-md bg-muted p-3">
              <span className="text-sm text-muted-foreground">Change</span>
              <span className="font-semibold tabular-nums">{inr(change)}</span>
            </div>
          </TabsContent>

          <TabsContent value="card" className="pt-4">
            <Select value="visa" onValueChange={() => {}}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="visa">Visa / Mastercard</SelectItem>
                <SelectItem value="rupay">RuPay</SelectItem>
                <SelectItem value="amex">Amex</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-2">Swipe / tap on your POS terminal, then complete the bill.</p>
          </TabsContent>

          {(["upi", "qr"] as const).map((m) => (
            <TabsContent key={m} value={m} className="pt-4 text-center space-y-2">
              {upiQr ? <img src={upiQr} alt="UPI QR" className="mx-auto rounded-md border" /> : <div className="h-[220px] grid place-items-center"><QrCode className="size-12 text-muted-foreground" /></div>}
              <p className="text-sm font-medium">Pay {inr(due)} to {shop?.shop_name ?? "shop"}</p>
              <p className="text-xs text-muted-foreground">Scan with any UPI app{shop?.upi_id ? ` · ${shop.upi_id}` : ""}</p>

            </TabsContent>
          ))}

          <TabsContent value="split" className="pt-4 space-y-3">
            <p className="text-xs text-muted-foreground">Split the bill across modes. Anything left as <b>Credit</b> is recorded as unpaid (khata) against the customer.</p>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-xs">Cash</Label><Input type="number" value={sCash} onChange={(e) => setSCash(e.target.value)} placeholder="0" /></div>
              <div><Label className="text-xs">Card</Label><Input type="number" value={sCard} onChange={(e) => setSCard(e.target.value)} placeholder="0" /></div>
              <div><Label className="text-xs">UPI</Label><Input type="number" value={sUpi} onChange={(e) => setSUpi(e.target.value)} placeholder="0" /></div>
              <div><Label className="text-xs">Credit (unpaid)</Label><Input type="number" value={sCredit} onChange={(e) => setSCredit(e.target.value)} placeholder="0" /></div>
            </div>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setSCash(Math.max(0, splitRemaining + splitCash).toFixed(2))}>Rest to cash</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setSCredit(Math.max(0, splitRemaining + splitCredit).toFixed(2))}>Rest to credit</Button>
            </div>
            <div className={`flex justify-between rounded-md p-3 ${Math.abs(splitRemaining) < 0.01 ? "bg-muted" : "bg-warning/15 text-warning"}`}>
              <span className="text-sm">{splitRemaining > 0 ? "Still to allocate" : splitRemaining < 0 ? "Change to return" : "Fully allocated"}</span>
              <span className="font-semibold tabular-nums">{inr(Math.abs(splitRemaining))}</span>
            </div>
            {splitCredit > 0 && !customerName.trim() && !customerPhone.trim() && (
              <p className="text-xs text-destructive">Add a customer name or phone before recording credit.</p>
            )}
            {availableCredit !== null && <p className={`text-sm ${creditBlocked ? "text-destructive" : "text-muted-foreground"}`}>{creditBalance.isLoading ? "Checking credit balance…" : creditBalance.error ? "Credit balance unavailable" : `Available credit: ${inr(availableCredit)}`}{creditBlocked && !creditBalance.isLoading && !creditBalance.error ? " · Credit limit exceeded" : ""}</p>}
            {splitUpi > 0 && upiQr && <img src={upiQr} alt="UPI QR" className="mx-auto rounded-md border" />}
          </TabsContent>
        </Tabs>

        {loyaltyOn && member.data && (
          <div className="rounded-md border p-3 space-y-2 text-sm">
            <div className="flex justify-between"><span>Loyalty points</span><b className="tabular-nums">{member.data.points}</b></div>
            <div className="flex gap-2 items-center">
              <Input type="number" placeholder="Points to redeem" value={redeemPts} onChange={(e) => setRedeemPts(e.target.value)} className="h-9" />
              <Button type="button" size="sm" variant="outline" onClick={() => setRedeemPts(String(maxRedeem))}>Max</Button>
            </div>
            {loyaltyDiscount > 0 && <div className="flex justify-between text-success"><span>Points discount</span><span>- {inr(loyaltyDiscount)}</span></div>}
            <div className="text-xs text-muted-foreground">Will earn {earned} point(s) on this bill</div>
          </div>
        )}

        <DialogFooter className="gap-2 flex-wrap sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button variant="secondary" onClick={() => complete("none")} disabled={loading || insufficient || creditBlocked}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null} Complete
          </Button>
          <Button variant="secondary" onClick={() => complete("share")} disabled={loading || insufficient || creditBlocked}>
            <MessageCircle className="size-4" /> Complete & Share
          </Button>
          <Button onClick={() => complete("print")} disabled={loading || insufficient || creditBlocked}>
            <Printer className="size-4" /> Complete & Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


type CompleteAction = "none" | "print" | "share";
type ShareInfo = { billNo: string; phone: string; total: number; receipt: ReceiptInput; autoPrinted?: boolean };

function ShareBillDialog({ info, onClose }: { info: ShareInfo | null; onClose: () => void }) {
  const [phone, setPhone] = useState("");
  useEffect(() => { setPhone(info?.phone ?? ""); }, [info]);
  const url = info && typeof window !== "undefined" ? `${window.location.origin}/i/${info.billNo}` : "";
  const r = info?.receipt;
  const shopName = r?.shop?.shop_name || "our store";
  const savings = r ? Math.max(0, r.items.reduce((s, it) => s + ((it.mrp ?? 0) > it.unit_price ? ((it.mrp ?? 0) - it.unit_price) * it.qty : 0), 0) + r.lineDiscount + r.billDisc) : 0;
  const msg = info
    ? [
        `Thank you for shopping at ${shopName}!`,
        `Bill: ${info.billNo}`,
        `Total: Rs.${info.total.toFixed(2)}`,
        savings > 0 ? `You saved: Rs.${savings.toFixed(2)}` : null,
        r?.loyalty ? `Points earned: ${r.loyalty.earned}${r.loyalty.balance != null ? ` (balance ${r.loyalty.balance})` : ""}` : null,
        `View bill: ${url}`,
      ].filter(Boolean).join("\n")
    : "";
  const num = waNumber(phone);
  const sendWhatsApp = () => {
    if (!num) return toast.error("Enter a valid 10-digit mobile number");
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  const savePdf = async () => {
    if (!r) return;
    const blob = (await generateReceipt(r, "blob")) as Blob;
    const where = await saveBillFile(blob, `${r.bill_no}.pdf`);
    if (where !== "cancelled") toast.success(where === "download" ? "Saved to Downloads" : where === "share" ? "Shared" : `Saved to ${where}`);
  };
  return (
    <Dialog open={!!info} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Bill {info?.billNo}</DialogTitle>
          <DialogDescription>Total {info ? inr(info.total) : ""}{info?.autoPrinted ? " · sent to printer" : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Customer WhatsApp number</Label>
            <div className="flex gap-2">
              <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" onKeyDown={(e) => e.key === "Enter" && sendWhatsApp()} />
              <Button onClick={sendWhatsApp}><MessageCircle className="size-4" /> Send</Button>
            </div>
            {phone && !num && <p className="text-xs text-destructive mt-1">Number looks wrong.</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => r && generateReceipt(r, "print")}><Printer className="size-4" /> Print</Button>
            <Button variant="outline" onClick={savePdf}><Download className="size-4" /> Save PDF</Button>
            <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(url); toast.success("Link copied"); }}>
              <Copy className="size-4" /> Copy link
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                if (navigator.share) {
                  try { await navigator.share({ title: `Bill ${info?.billNo}`, text: msg }); }
                  catch { /* user cancelled */ }
                } else { navigator.clipboard?.writeText(msg); toast.success("Copied"); }
              }}
            >
              <Share2 className="size-4" /> Share…
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
