import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activity-log";
import { useStoreId, useActiveStore } from "@/lib/active-store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inr } from "@/lib/format";
import { reprintSale } from "@/lib/reprint";
import { toast } from "sonner";
import { BookOpen, Printer, WalletCards } from "lucide-react";
import { CashCount } from "@/components/cash-count";
import { canManage, useMyRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/day-book")({
  ssr: false,
  component: DayBook,
  head: () => pageMeta("Day Book — Bazaar POS", "See daily sales, cash movements, expenses, and print a closing slip."),
});

function indiaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] ?? char));
}

function DayBook() {
  const storeId = useStoreId();
  const { store } = useActiveStore();
  const { data: roles } = useMyRoles();
  const manager = canManage(roles);
  const qc = useQueryClient();
  const today = indiaToday();
  const [day, setDay] = useState(today);
  const [dayTo, setDayTo] = useState(today);
  const [dropOpen, setDropOpen] = useState(false);
  const [dropDay, setDropDay] = useState(today);
  const [dropAmount, setDropAmount] = useState("");
  const [dropDestination, setDropDestination] = useState("safe");
  const [dropNotes, setDropNotes] = useState("");
  const [savingDrop, setSavingDrop] = useState(false);

  const from = useMemo(() => new Date(`${day}T00:00:00`).toISOString(), [day]);
  const to = useMemo(() => new Date(`${dayTo}T23:59:59.999`).toISOString(), [dayTo]);
  const sales = useQuery({
    queryKey: ["daybook-sales", storeId, day, dayTo],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales")
        .select("id,bill_no,created_at,customer_name,grand_total,payment_mode,amount_cash,amount_card,amount_upi,amount_other,credit_amount,status")
        .eq("store_id", storeId).in("status", ["completed", "credit"]).gte("created_at", from).lte("created_at", to).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const expenses = useQuery({
    queryKey: ["daybook-expenses", storeId, day, dayTo],
    queryFn: async () => {
      const { data, error } = await supabase.from("expenses").select("id,category,payee,amount,payment_mode,notes,spent_on")
        .eq("store_id", storeId).gte("spent_on", day).lte("spent_on", dayTo).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const creditCollections = useQuery({
    queryKey: ["daybook-collections", storeId, day, dayTo],
    queryFn: async () => {
      const { data, error } = await supabase.from("credit_collections").select("id,amount,payment_mode,customer_name,customer_phone,collected_at,notes")
        .eq("store_id", storeId).gte("collected_at", from).lte("collected_at", to).order("collected_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const cashDrops = useQuery({
    queryKey: ["cash-drops", storeId, day, dayTo],
    queryFn: async () => {
      const { data, error } = await supabase.from("cash_drops").select("id,business_date,amount,destination,notes,created_at")
        .eq("store_id", storeId).gte("business_date", day).lte("business_date", dayTo).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const closing = useQuery({
    enabled: manager && day === dayTo,
    queryKey: ["daybook-closing", storeId, day],
    queryFn: async () => {
      const { data, error } = await supabase.from("cash_closings").select("opening_float,counted_cash,variance,expected_cash,cash_payouts")
        .eq("store_id", storeId).eq("business_date", day).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const totals = useMemo(() => {
    const rows = sales.data ?? [];
    const sum = (key: "amount_cash" | "amount_card" | "amount_upi" | "amount_other" | "credit_amount" | "grand_total") => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
    const expenseRows = expenses.data ?? [];
    const collectionRows = creditCollections.data ?? [];
    const drops = cashDrops.data ?? [];
    const cashExpenses = expenseRows.filter((row) => row.payment_mode === "cash").reduce((total, row) => total + Number(row.amount), 0);
    const cashCollections = collectionRows.filter((row) => row.payment_mode === "cash").reduce((total, row) => total + Number(row.amount), 0);
    return {
      bills: rows.length, gross: sum("grand_total"), cash: sum("amount_cash"), card: sum("amount_card"), upi: sum("amount_upi"), other: sum("amount_other"), credit: sum("credit_amount"),
      expenses: expenseRows.reduce((total, row) => total + Number(row.amount), 0), cashExpenses,
      collections: collectionRows.reduce((total, row) => total + Number(row.amount), 0), cashCollections,
      cashDrops: drops.reduce((total, row) => total + Number(row.amount), 0),
    };
  }, [sales.data, expenses.data, creditCollections.data, cashDrops.data]);

  const saveDrop = async () => {
    const amount = Number(dropAmount);
    if (!Number.isFinite(amount) || amount <= 0) return toast.error("Enter a cash-drop amount greater than zero");
    if (!storeId) return toast.error("Choose a store first");
    setSavingDrop(true);
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) { setSavingDrop(false); return toast.error("Sign in again before recording a cash drop"); }
    const { data, error } = await supabase.from("cash_drops").insert({ store_id: storeId, business_date: dropDay, amount, destination: dropDestination, notes: dropNotes.trim() || null, created_by: user.user.id }).select("id").single();
    setSavingDrop(false);
    if (error) return toast.error(error.message);
    void logActivity("day-book", "cash-drop", `Moved ${amount.toFixed(2)} from drawer to ${dropDestination}`, { entityId: data.id, details: { amount, destination: dropDestination, business_date: dropDay } });
    toast.success("Cash drop recorded");
    setDropAmount(""); setDropNotes(""); setDropDestination("safe"); setDropOpen(false);
    await qc.invalidateQueries({ queryKey: ["cash-drops", storeId] });
    await qc.invalidateQueries({ queryKey: ["daybook-closing", storeId] });
  };

  const printZReport = () => {
    const opening = closing.data ? inr(closing.data.opening_float) : "Not recorded";
    const closingLines = manager && closing.data
      ? `<tr><td>Counted cash</td><td class="right">${inr(closing.data.counted_cash)}</td></tr><tr><td>Variance</td><td class="right">${inr(closing.data.variance)}</td></tr>`
      : manager ? `<tr><td>Counted cash / variance</td><td class="right">Not submitted</td></tr>` : "";
    const rows = [
      ["Opening float", opening], ["Cash sales", inr(totals.cash)], ["UPI sales", inr(totals.upi)], ["Card sales", inr(totals.card)],
      ["Credit given", inr(totals.credit)], ["Customer credit collections", inr(totals.collections)], ["Cash expenses", inr(totals.cashExpenses)],
      ["Cash drops to safe / bank", inr(totals.cashDrops)],
    ].map(([label, amount]) => `<tr><td>${escapeHtml(label)}</td><td class="right">${escapeHtml(amount)}</td></tr>`).join("");
    const popup = window.open("", "_blank", "width=420,height=720");
    if (!popup) return toast.error("Allow pop-ups to print the closing slip");
    popup.document.write(`<!doctype html><html><head><title>Z Report</title><style>@page{size:80mm auto;margin:3mm}body{font:12px monospace;width:74mm;margin:0 auto;color:#111}.center{text-align:center}.right{text-align:right}h2{font-size:16px;margin:6px 0}table{width:100%;border-collapse:collapse}td{padding:3px 0;border-bottom:1px dotted #999}tfoot{font-weight:bold}.note{font-size:10px;margin-top:8px}</style></head><body><div class="center"><h2>${escapeHtml(store?.name || "Store")}</h2><div>DAY BOOK / Z REPORT</div><div>${escapeHtml(day)}${dayTo !== day ? ` — ${escapeHtml(dayTo)}` : ""}</div></div><hr/><table>${rows}<tr><td>Total cash drops</td><td class="right">${inr(totals.cashDrops)}</td></tr>${closingLines}<tfoot><tr><td>Gross sales</td><td class="right">${inr(totals.gross)}</td></tr></tfoot></table><div class="note">${manager ? "Printed from Bazaar POS" : "Counted cash and variance are manager-only."}</div><script>window.onload=()=>setTimeout(()=>window.print(),200)</script></body></html>`);
    popup.document.close();
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-6xl">
      <div className="flex items-end justify-between flex-wrap gap-3 print:hidden">
        <div><h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2"><BookOpen className="size-6" /> Day Book</h1><p className="text-sm text-muted-foreground">Daily sales, expenses, collections, and drawer movements.</p></div>
        <div className="flex items-center gap-2 flex-wrap">
          <Input type="date" aria-label="Day book start date" className="w-40" value={day} onChange={(event) => { const value = event.target.value; setDay(value); if (value > dayTo) setDayTo(value); }} />
          <span className="text-muted-foreground text-sm">→</span>
          <Input type="date" aria-label="Day book end date" className="w-40" value={dayTo} min={day} onChange={(event) => setDayTo(event.target.value)} />
          <Button variant="ghost" size="sm" onClick={() => { setDay(today); setDayTo(today); }}>Today</Button>
          <Button variant="outline" onClick={printZReport}><Printer className="size-4" /> Z report</Button>
          <Button onClick={() => { setDropDay(today); setDropOpen(true); }}><WalletCards className="size-4" /> Cash drop</Button>
        </div>
      </div>

      <CashCount />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Box label="Money in (sales)" value={inr(totals.gross)} sub={`${totals.bills} bills`} />
        <Box label="Money out (expenses)" value={inr(totals.expenses)} sub={`${expenses.data?.length ?? 0} entries`} />
        <Box label="Net for the day" value={inr(totals.gross - totals.expenses)} sub={totals.gross - totals.expenses >= 0 ? "Positive" : "Negative"} />
        <Box label="Cash in hand (sales)" value={inr(totals.cash)} sub={`UPI ${inr(totals.upi)} · Card ${inr(totals.card)} · Credit ${inr(totals.credit)}`} />
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b font-semibold text-sm">Sales</div>
        {!sales.data?.length ? <div className="p-8 text-center text-sm text-muted-foreground">No bills on this day.</div> : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-muted/50 text-left"><tr><th className="px-4 py-2.5">Date & time</th><th className="px-4 py-2.5">Bill</th><th className="px-4 py-2.5">Customer</th><th className="px-4 py-2.5">Mode</th><th className="px-4 py-2.5 text-right">Credit</th><th className="px-4 py-2.5 text-right">Total</th><th className="print:hidden" /></tr></thead>
          <tbody className="divide-y">{sales.data.map((row) => <tr key={row.id}><td className="px-4 py-2.5">{new Date(row.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td className="px-4 py-2.5 font-mono text-xs">{row.bill_no}</td><td className="px-4 py-2.5 text-muted-foreground">{row.customer_name ?? "—"}</td><td className="px-4 py-2.5 capitalize">{row.payment_mode}</td><td className="px-4 py-2.5 text-right tabular-nums">{Number(row.credit_amount) > 0 ? inr(row.credit_amount) : "—"}</td><td className="px-4 py-2.5 text-right tabular-nums font-medium">{inr(row.grand_total)}</td><td className="px-2 py-1.5 print:hidden"><Button size="icon" variant="ghost" title="Print bill" onClick={() => reprintSale(row.id).catch((error) => toast.error(error?.message ?? "Print failed"))}><Printer className="size-4" /></Button></td></tr>)}</tbody>
          <tfoot><tr className="border-t bg-muted/30 font-semibold"><td className="px-4 py-2" colSpan={4}>Total</td><td className="px-4 py-2 text-right">{inr(totals.credit)}</td><td className="px-4 py-2 text-right">{inr(totals.gross)}</td><td /></tr></tfoot>
        </table></div>}
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between gap-3"><span className="font-semibold text-sm">Credit collections</span><strong>{inr(totals.collections)}</strong></div>
        {!creditCollections.data?.length ? <div className="p-6 text-sm text-muted-foreground">No credit collections in this range.</div> : <div className="divide-y">{creditCollections.data.map((row) => <div key={row.id} className="px-4 py-3 flex justify-between gap-3 text-sm"><div><div className="font-medium">{row.customer_name || row.customer_phone || "Customer"}</div><div className="text-xs text-muted-foreground">{new Date(row.collected_at).toLocaleString("en-IN")} · {row.payment_mode}{row.notes ? ` · ${row.notes}` : ""}</div></div><strong>{inr(row.amount)}</strong></div>)}</div>}
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between gap-3"><span className="font-semibold text-sm">Cash drops</span><strong>{inr(totals.cashDrops)}</strong></div>
        {!cashDrops.data?.length ? <div className="p-6 text-sm text-muted-foreground">No drawer transfers recorded in this range.</div> : <div className="divide-y">{cashDrops.data.map((row) => <div key={row.id} className="px-4 py-3 flex justify-between gap-3 text-sm"><div><div className="font-medium">To {row.destination}</div><div className="text-xs text-muted-foreground">{row.business_date} · {new Date(row.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}{row.notes ? ` · ${row.notes}` : ""}</div></div><strong>{inr(row.amount)}</strong></div>)}</div>}
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b font-semibold text-sm">Expenses</div>
        {!expenses.data?.length ? <div className="p-8 text-center text-sm text-muted-foreground">No expenses on this day.</div> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50 text-left"><tr><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Category</th><th className="px-4 py-2.5">Payee</th><th className="px-4 py-2.5">Mode</th><th className="px-4 py-2.5 text-right">Amount</th></tr></thead><tbody className="divide-y">{expenses.data.map((row) => <tr key={row.id}><td className="px-4 py-2.5">{row.spent_on}</td><td className="px-4 py-2.5">{row.category}</td><td className="px-4 py-2.5 text-muted-foreground">{row.payee ?? "—"}</td><td className="px-4 py-2.5 capitalize">{row.payment_mode}</td><td className="px-4 py-2.5 text-right font-medium">{inr(row.amount)}</td></tr>)}</tbody></table></div>}
      </Card>

      <Dialog open={dropOpen} onOpenChange={(value) => !savingDrop && setDropOpen(value)}>
        <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Record cash drop</DialogTitle><DialogDescription>Track cash moved from the drawer to the bank or safe. This amount is included in cash closing calculations.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="drop-day">Business date</Label><Input id="drop-day" type="date" max={today} value={dropDay} onChange={(event) => setDropDay(event.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="drop-amount">Amount</Label><Input id="drop-amount" type="number" min="0.01" step="0.01" value={dropAmount} onChange={(event) => setDropAmount(event.target.value)} /></div>
            <div className="space-y-1.5"><Label>Destination</Label><Select value={dropDestination} onValueChange={setDropDestination}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="safe">Safe</SelectItem><SelectItem value="bank">Bank</SelectItem></SelectContent></Select></div>
            <div className="space-y-1.5"><Label htmlFor="drop-notes">Note (optional)</Label><Textarea id="drop-notes" value={dropNotes} onChange={(event) => setDropNotes(event.target.value)} /></div>
          </div>
          <DialogFooter><Button variant="outline" disabled={savingDrop} onClick={() => setDropOpen(false)}>Cancel</Button><Button disabled={savingDrop} onClick={() => void saveDrop()}>{savingDrop ? "Saving…" : "Record drop"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub: string }) {
  return <Card className="p-5"><div className="text-sm text-muted-foreground">{label}</div><div className="text-2xl font-semibold mt-1 tabular-nums">{value}</div><div className="text-xs text-muted-foreground/70 mt-0.5 truncate">{sub}</div></Card>;
}