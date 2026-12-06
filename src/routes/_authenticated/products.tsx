import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { logActivity } from "@/lib/activity-log";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useStoreId } from "@/lib/active-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { ScannerPanel } from "@/components/camera-scanner";
import { Package, Plus, Search, Sparkles, Loader2, Camera, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { lookupBarcode } from "@/lib/barcode-lookup.functions";
import { inr } from "@/lib/format";
import { parseCatalogCsv, toCatalogCsv } from "@/lib/workflow-rules";

export const Route = createFileRoute("/_authenticated/products")({
  ssr: false,
  component: ProductsPage,
  head: () => pageMeta("Products — Bazaar POS", "Manage product barcodes, pricing, tax and stock settings."),
});

type ProductRow = {
  id: string; barcode: string | null; name: string; brand: string | null;
  category_id: string | null; unit: string; sold_by: string;
  purchase_price: number; selling_price: number; mrp: number; price_per_kg: number;
  net_weight_g: number | null; tax_pct: number; margin_pct: number;
  stock_qty: number; min_qty: number; max_qty: number;
  mfg_date: string | null; expiry_date: string | null; is_active: boolean;
};

const empty = {
  barcode: "", name: "", brand: "", category_id: "", unit: "pcs", sold_by: "unit",
  purchase_price: "", selling_price: "", mrp: "", price_per_kg: "", net_weight_g: "",
  tax_pct: "0", margin_pct: "", stock_qty: "0", min_qty: "0", max_qty: "0",
  mfg_date: "", expiry_date: "", is_active: true,
};

function ProductsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [form, setForm] = useState<typeof empty>(empty);
  const [looking, setLooking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoFillEnabled, setAutoFillEnabled] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [priceDrafts, setPriceDrafts] = useState<Record<string, { selling: string; mrp: string; min: string }>>({});
  const [csvSummary, setCsvSummary] = useState<{ added: number; duplicate: number; invalid: number } | null>(null);
  const csvRef = useRef<HTMLInputElement | null>(null);
  const lookupFn = useServerFn(lookupBarcode);
  const storeId = useStoreId();

  const productsQ = useQuery({
    queryKey: ["all-products", storeId],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").eq("store_id", storeId).order("name");
      if (error) throw error;
      return (data ?? []) as unknown as ProductRow[];
    },
  });

  const categoriesQ = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id,name").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return productsQ.data ?? [];
    return (productsQ.data ?? []).filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.barcode ?? "").toLowerCase().includes(q) ||
      (p.brand ?? "").toLowerCase().includes(q),
    );
  }, [productsQ.data, search]);

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (p: ProductRow) => {
    setEditing(p);
    setForm({
      barcode: p.barcode ?? "", name: p.name, brand: p.brand ?? "", category_id: p.category_id ?? "",
      unit: p.unit, sold_by: p.sold_by,
      purchase_price: String(p.purchase_price), selling_price: String(p.selling_price),
      mrp: String(p.mrp), price_per_kg: String(p.price_per_kg),
      net_weight_g: p.net_weight_g != null ? String(p.net_weight_g) : "",
      tax_pct: String(p.tax_pct), margin_pct: String(p.margin_pct),
      stock_qty: String(p.stock_qty), min_qty: String(p.min_qty), max_qty: String(p.max_qty),
      mfg_date: p.mfg_date ?? "", expiry_date: p.expiry_date ?? "", is_active: p.is_active,
    });
    setOpen(true);
  };

  const recalcFromMargin = (margin: string) => {
    const cost = parseFloat(form.purchase_price) || 0;
    const m = parseFloat(margin) || 0;
    const sp = cost * (1 + m / 100);
    setForm((f) => ({ ...f, margin_pct: margin, selling_price: sp ? sp.toFixed(2) : "" }));
  };
  const recalcFromSelling = (sp: string) => {
    const cost = parseFloat(form.purchase_price) || 0;
    const s = parseFloat(sp) || 0;
    const m = cost > 0 ? ((s - cost) / cost) * 100 : 0;
    setForm((f) => ({ ...f, selling_price: sp, margin_pct: cost > 0 ? m.toFixed(2) : "" }));
  };

  const autofill = async (barcode: string) => {
    if (!barcode) return;
    setLooking(true);
    try {
      const r = await lookupFn({ data: { barcode } });
      if (r.source === "none") { toast.info(`No info for ${barcode}. Enter manually.`); return; }
      setForm((f) => ({
        ...f,
        name: f.name || r.name || "",
        brand: f.brand || r.brand || "",
        net_weight_g: f.net_weight_g || (r.net_weight_g ? String(r.net_weight_g) : ""),
      }));
      toast.success(`Auto-filled from ${r.source === "openfoodfacts" ? "OpenFoodFacts" : "AI"}`);
    } catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Lookup failed"); }
    finally { setLooking(false); }
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error("Name required");
    setSaving(true);
    const payload = {
      barcode: form.barcode || null,
      name: form.name.trim(),
      brand: form.brand || null,
      category_id: form.category_id || null,
      unit: form.unit, sold_by: form.sold_by,
      purchase_price: Number(form.purchase_price) || 0,
      selling_price: Number(form.selling_price) || 0,
      mrp: Number(form.mrp) || 0,
      price_per_kg: Number(form.price_per_kg) || 0,
      net_weight_g: form.net_weight_g ? Number(form.net_weight_g) : null,
      tax_pct: Number(form.tax_pct) || 0,
      margin_pct: Number(form.margin_pct) || 0,
      stock_qty: Number(form.stock_qty) || 0,
      min_qty: Number(form.min_qty) || 0,
      max_qty: Number(form.max_qty) || 0,
      mfg_date: form.mfg_date || null,
      expiry_date: form.expiry_date || null,
      is_active: form.is_active,
      store_id: storeId,
    };
    const res = editing
      ? await supabase.from("products").update(payload).eq("id", editing.id)
      : await supabase.from("products").insert(payload);
    setSaving(false);
    if (res.error) return toast.error(res.error.message);
    void logActivity("products", editing ? "update" : "create", `${editing ? "Updated" : "Added"} product ${payload.name} (stock ${payload.stock_qty}, price ${payload.selling_price})`, { entityId: editing?.id ?? null, details: { name: payload.name, selling_price: payload.selling_price, purchase_price: payload.purchase_price, stock_qty: payload.stock_qty } });
    toast.success(editing ? "Updated" : "Product added");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["all-products"] });
    qc.invalidateQueries({ queryKey: ["billing-products"] });
    qc.invalidateQueries({ queryKey: ["inv-products"] });
    qc.invalidateQueries({ queryKey: ["inv-belowmin"] });
    qc.invalidateQueries({ queryKey: ["inv-expiring"] });
    qc.invalidateQueries({ queryKey: ["inv-stock"] });
  };

  const remove = async (p: ProductRow) => {
    if (!confirm(`Delete ${p.name}?`)) return;
    const { error } = await supabase.from("products").update({ is_active: false }).eq("id", p.id);
    if (error) return toast.error(error.message);
    void logActivity("products", "archive", `Archived product ${p.name}`, { entityId: p.id });
    toast.success("Archived");
    qc.invalidateQueries({ queryKey: ["all-products"] });
  };

  const toggleSelected = (id: string, checked: boolean) => setSelectedIds((previous) => {
    const next = new Set(previous);
    if (checked) next.add(id); else next.delete(id);
    return next;
  });

  const fieldValue = (p: ProductRow, field: "selling" | "mrp" | "min") => {
    const draft = priceDrafts[p.id]?.[field];
    if (draft !== undefined) return draft;
    if (field === "selling") return String(p.sold_by === "weight" ? p.price_per_kg : p.selling_price);
    if (field === "mrp") return String(p.mrp);
    return String(p.min_qty);
  };

  const updateDraft = (p: ProductRow, field: "selling" | "mrp" | "min", value: string) => {
    setPriceDrafts((previous) => {
      const current = previous[p.id] ?? {
        selling: String(p.sold_by === "weight" ? p.price_per_kg : p.selling_price),
        mrp: String(p.mrp),
        min: String(p.min_qty),
      };
      return { ...previous, [p.id]: { ...current, [field]: value } };
    });
  };

  const saveInline = async (p: ProductRow, field: "selling" | "mrp" | "min") => {
    const raw = fieldValue(p, field);
    const value = Number(raw);
    if (!raw.trim() || !Number.isFinite(value) || value < 0) {
      toast.error("Enter a valid non-negative amount");
      return;
    }
    const previousValue = field === "selling" ? (p.sold_by === "weight" ? p.price_per_kg : p.selling_price) : field === "mrp" ? p.mrp : p.min_qty;
    if (value === Number(previousValue)) return;
    const update = field === "selling"
      ? p.sold_by === "weight" ? { price_per_kg: value } : { selling_price: value }
      : field === "mrp" ? { mrp: value } : { min_qty: value };
    const { error } = await supabase.from("products").update(update).eq("id", p.id).eq("store_id", storeId);
    if (error) return toast.error(error.message);
    void logActivity("products", "update", `Changed ${field} for ${p.name} to ${value}`, { entityId: p.id, details: { field, value } });
    toast.success(`${field === "min" ? "Minimum stock" : field === "selling" ? "Selling price" : "MRP"} updated`);
    setPriceDrafts((previous) => { const next = { ...previous }; delete next[p.id]; return next; });
    await qc.invalidateQueries({ queryKey: ["all-products"] });
    await qc.invalidateQueries({ queryKey: ["billing-products"] });
  };

  const exportCsv = () => {
    const columns = ["name", "barcode", "brand", "unit", "sold_by", "purchase_price", "selling_price", "price_per_kg", "mrp", "tax_pct", "stock_qty", "min_qty", "max_qty", "net_weight_g", "mfg_date", "expiry_date"];
    const selected = (productsQ.data ?? []).filter((p) => selectedIds.size ? selectedIds.has(p.id) : filtered.some((item) => item.id === p.id));
    const csv = toCatalogCsv(selected.map((p) => ({ ...p })), columns);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "product-catalog.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const importCsv = async (file: File) => {
    const rows = parseCatalogCsv(await file.text());
    const existing = new Set((productsQ.data ?? []).map((p) => (p.barcode ?? "").trim()).filter(Boolean));
    const seen = new Set<string>();
    const payloads: Array<Record<string, unknown>> = [];
    let duplicate = 0;
    let invalid = 0;
    const numericKeys = ["purchase_price", "selling_price", "price_per_kg", "mrp", "tax_pct", "stock_qty", "min_qty", "max_qty", "net_weight_g", "margin_pct"];
    for (const row of rows) {
      const name = row.name?.trim();
      const barcode = row.barcode?.trim() ?? "";
      if (!name) { invalid += 1; continue; }
      if (barcode && (existing.has(barcode) || seen.has(barcode))) { duplicate += 1; continue; }
      const invalidNumber = numericKeys.some((key) => row[key] && (!Number.isFinite(Number(row[key])) || Number(row[key]) < 0));
      if (invalidNumber) { invalid += 1; continue; }
      if (barcode) seen.add(barcode);
      payloads.push({
        store_id: storeId, name, barcode: barcode || null, brand: row.brand || null,
        unit: row.unit || "pcs", sold_by: row.sold_by === "weight" ? "weight" : "unit",
        purchase_price: Number(row.purchase_price) || 0, selling_price: Number(row.selling_price) || 0,
        price_per_kg: Number(row.price_per_kg) || 0, mrp: Number(row.mrp) || 0,
        tax_pct: Number(row.tax_pct) || 0, stock_qty: Number(row.stock_qty) || 0,
        min_qty: Number(row.min_qty) || 0, max_qty: Number(row.max_qty) || 0,
        margin_pct: Number(row.margin_pct) || 0, net_weight_g: row.net_weight_g ? Number(row.net_weight_g) : null,
        mfg_date: row.mfg_date || null, expiry_date: row.expiry_date || null, is_active: true,
      });
    }
    let added = 0;
    if (payloads.length) {
      const { error } = await supabase.from("products").insert(payloads as never);
      if (error) { toast.error(error.message); return; }
      added = payloads.length;
      await qc.invalidateQueries({ queryKey: ["all-products"] });
      await qc.invalidateQueries({ queryKey: ["billing-products"] });
    }
    setCsvSummary({ added, duplicate, invalid });
    toast.success(`Catalog import: ${added} added, ${duplicate} duplicate barcode(s), ${invalid} invalid row(s)`);
  };

  const printLabels = async (size: "50x25" | "38x25") => {
    const selected = (productsQ.data ?? []).filter((p) => selectedIds.has(p.id) && p.barcode);
    if (!selected.length) return toast.error("Select products with barcodes first");
    const popup = window.open("", "_blank", "width=720,height=720");
    if (!popup) return toast.error("Allow pop-ups to print labels");
    const { default: JsBarcode } = await import("jsbarcode");
    const width = size === "50x25" ? 50 : 38;
    const labelRows = selected.map((p, index) => {
      const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] ?? char));
      const price = p.sold_by === "weight" ? `${inr(p.price_per_kg)}/kg` : inr(p.selling_price);
      return `<section class="label"><div class="shop">Bazaar POS</div><div class="name">${safe(p.name)}</div><div class="weight">${p.net_weight_g ? `${Number(p.net_weight_g)} g` : ""}</div><div class="prices">MRP ${inr(p.mrp)} · Our price ${price}</div><svg id="barcode-${index}"></svg></section>`;
    }).join("");
    popup.document.write(`<!doctype html><html><head><title>Product labels</title><style>@page{size:auto;margin:0}*{box-sizing:border-box}body{margin:0;font:7pt Arial,sans-serif;color:#111}.label{width:${width}mm;height:25mm;padding:1mm 1.5mm;overflow:hidden;border-bottom:1px dashed #aaa;page-break-after:always;display:flex;flex-direction:column;align-items:center;justify-content:center}.shop{font-size:6pt;font-weight:bold}.name{font-size:8pt;font-weight:bold;max-width:100%;white-space:nowrap;overflow:hidden}.weight{font-size:6pt}.prices{font-size:6pt;white-space:nowrap}svg{max-width:100%;height:auto}.label:last-child{page-break-after:auto}</style></head><body>${labelRows}</body></html>`);
    popup.document.close();
    selected.forEach((product, index) => {
      const svg = popup.document.getElementById(`barcode-${index}`);
      if (svg) JsBarcode(svg, product.barcode ?? "", { format: "CODE128", width: 1, height: 22, displayValue: true, fontSize: 8, margin: 0 });
    });
    popup.focus();
    window.setTimeout(() => popup.print(), 250);
  };

  return (
    <div className="p-4 lg:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Package className="size-5 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <Badge variant="secondary">{productsQ.data?.length ?? 0}</Badge>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input ref={csvRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.currentTarget.value = ""; }} />
          <Button variant="outline" onClick={exportCsv}>Export CSV</Button>
          <Button variant="outline" onClick={() => csvRef.current?.click()}>Import CSV</Button>
          <Button variant="outline" disabled={!selectedIds.size} onClick={() => void printLabels("50x25")}>Labels 50×25</Button>
          <Button variant="outline" disabled={!selectedIds.size} onClick={() => void printLabels("38x25")}>Labels 38×25</Button>
          <Button onClick={openNew}><Plus className="size-4" /> Add product</Button>
        </div>
      </div>

      {csvSummary && <div role="status" className="text-sm rounded-md border p-3">Last import: {csvSummary.added} added · {csvSummary.duplicate} duplicate barcode(s) skipped · {csvSummary.invalid} invalid row(s) skipped.</div>}

      <Card className="p-3">
        <div className="relative">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name, brand or barcode…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </Card>

      <Card>
        <div className="overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead><Checkbox aria-label="Select all visible products" checked={filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id))} onCheckedChange={(checked) => setSelectedIds((previous) => {
                  const next = new Set(previous);
                  for (const product of filtered) { if (checked === true) next.add(product.id); else next.delete(product.id); }
                  return next;
                })} /></TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Barcode</TableHead>
                <TableHead>Sold by</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">MRP</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Required</TableHead>
                <TableHead className="text-right">Min stock</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => {
                const required = Math.max(0, Number(p.max_qty) - Number(p.stock_qty));
                return (
                  <TableRow key={p.id} className={!p.is_active ? "opacity-50" : ""}>
                    <TableCell><Checkbox aria-label={`Select ${p.name}`} checked={selectedIds.has(p.id)} onCheckedChange={(checked) => toggleSelected(p.id, checked === true)} /></TableCell>
                    <TableCell>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{p.brand ?? "—"}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{p.barcode ?? "—"}</TableCell>
                    <TableCell>
                      {p.sold_by === "weight" ? <Badge variant="outline">per kg</Badge> : <Badge variant="outline">unit</Badge>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{inr(p.purchase_price)}</TableCell>
                    <TableCell className="text-right"><Input aria-label={`MRP for ${p.name}`} type="number" min="0" step="0.01" className="w-24 ml-auto h-8 text-right" value={fieldValue(p, "mrp")} onChange={(event) => updateDraft(p, "mrp", event.target.value)} onBlur={() => void saveInline(p, "mrp")} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></TableCell>
                    <TableCell className="text-right"><Input aria-label={`Selling price for ${p.name}`} type="number" min="0" step="0.01" className="w-28 ml-auto h-8 text-right font-medium" value={fieldValue(p, "selling")} onChange={(event) => updateDraft(p, "selling", event.target.value)} onBlur={() => void saveInline(p, "selling")} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className={Number(p.stock_qty) <= Number(p.min_qty) && Number(p.min_qty) > 0 ? "text-destructive font-semibold" : ""}>
                        {Number(p.stock_qty)} {p.unit}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {required > 0 ? <span className="text-warning font-medium">{required} {p.unit}</span> : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-right"><Input aria-label={`Minimum stock for ${p.name}`} type="number" min="0" step="0.01" className="w-20 ml-auto h-8 text-right" value={fieldValue(p, "min")} onChange={(event) => updateDraft(p, "min", event.target.value)} onBlur={() => void saveInline(p, "min")} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="size-4" /></Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(p)}><Trash2 className="size-4" /></Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-10">No products yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit product" : "Add product"}</DialogTitle>
            <DialogDescription>All product details on one page — scan the barcode to start.</DialogDescription>
          </DialogHeader>

          <div className="space-y-6 pt-2">
            {/* Barcode row */}
            <div className="grid sm:grid-cols-[1fr_auto_auto] gap-2 items-end">
              <div>
                <Label className="text-xs">Barcode</Label>
                <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="8901234567890" />
              </div>
              <Button type="button" variant="outline" onClick={() => setScanOpen(true)}><Camera className="size-4" /> Scan</Button>
              <Button
                type="button"
                variant={autoFillEnabled ? "default" : "outline"}
                onClick={() => {
                  if (!autoFillEnabled) { setAutoFillEnabled(true); toast.info("Auto-fill enabled — click again to look up"); return; }
                  autofill(form.barcode);
                }}
                disabled={autoFillEnabled && (!form.barcode || looking)}
              >
                {looking ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {autoFillEnabled ? "Look up" : "Auto-fill off"}
              </Button>
            </div>

            {/* Basics */}
            <Section title="Basics">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Name *"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                <Field label="Brand"><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></Field>
                <Field label="Category">
                  <Select value={form.category_id || "none"} onValueChange={(v) => setForm({ ...form, category_id: v === "none" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      {categoriesQ.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Unit">
                  <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pcs">pcs</SelectItem>
                      <SelectItem value="kg">kg</SelectItem>
                      <SelectItem value="g">g</SelectItem>
                      <SelectItem value="L">L</SelectItem>
                      <SelectItem value="ml">ml</SelectItem>
                      <SelectItem value="pack">pack</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Net weight (g)"><Input type="number" value={form.net_weight_g} onChange={(e) => setForm({ ...form, net_weight_g: e.target.value })} placeholder="e.g. 500" /></Field>
                <Field label="GST %"><Input type="number" value={form.tax_pct} onChange={(e) => setForm({ ...form, tax_pct: e.target.value })} /></Field>
              </div>
            </Section>

            {/* Pricing */}
            <Section title="Pricing">
              <Field label="Sold by">
                <Select value={form.sold_by} onValueChange={(v) => setForm({ ...form, sold_by: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unit">Unit / piece</SelectItem>
                    <SelectItem value="weight">Weight (price per kg)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {form.sold_by === "unit" ? (
                <div className="grid sm:grid-cols-2 gap-3 mt-3">
                  <Field label="Purchase price (cost)"><Input type="number" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></Field>
                  <Field label="MRP"><Input type="number" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} /></Field>
                  <Field label="Margin %"><Input type="number" value={form.margin_pct} onChange={(e) => recalcFromMargin(e.target.value)} placeholder="auto from selling" /></Field>
                  <Field label="Selling price"><Input type="number" value={form.selling_price} onChange={(e) => recalcFromSelling(e.target.value)} /></Field>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 mt-3">
                  <Field label="Purchase price per kg"><Input type="number" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></Field>
                  <Field label="Selling price per kg *"><Input type="number" value={form.price_per_kg} onChange={(e) => setForm({ ...form, price_per_kg: e.target.value })} /></Field>
                </div>
              )}
            </Section>

            {/* Stock & Dates */}
            <Section title="Stock & Dates">
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Stock qty"><Input type="number" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} /></Field>
                <Field label="Min qty (alert)"><Input type="number" value={form.min_qty} onChange={(e) => setForm({ ...form, min_qty: e.target.value })} /></Field>
                <Field label="Max qty"><Input type="number" value={form.max_qty} onChange={(e) => setForm({ ...form, max_qty: e.target.value })} /></Field>
                <Field label="Manufacturing date"><Input type="date" value={form.mfg_date} onChange={(e) => setForm({ ...form, mfg_date: e.target.value })} /></Field>
                <Field label="Expiry date"><Input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></Field>
              </div>
              {form.max_qty && form.stock_qty && Number(form.max_qty) > Number(form.stock_qty) && (
                <div className="text-xs text-muted-foreground mt-2">Required to reach max: <span className="font-medium text-warning">{Number(form.max_qty) - Number(form.stock_qty)} {form.unit}</span></div>
              )}
            </Section>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : null} Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Scan barcode</DialogTitle></DialogHeader>
          <ScannerPanel
            active={scanOpen}
            onCameraError={() => setScanOpen(false)}
            onScan={(code) => {
              setForm((f) => ({ ...f, barcode: code }));
              setScanOpen(false);
              if (autoFillEnabled) autofill(code);
            }}
          />
          <DialogFooter><Button variant="outline" onClick={() => setScanOpen(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border rounded-lg p-4">
      <div className="font-semibold text-sm mb-3">{title}</div>
      {children}
    </div>
  );
}
