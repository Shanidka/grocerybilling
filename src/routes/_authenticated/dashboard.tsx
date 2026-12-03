import { pageMeta } from "@/lib/page-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useStoreId } from "@/lib/active-store";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inr } from "@/lib/format";
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Boxes, ClipboardCheck, HandCoins, PackageCheck, Receipt, ScanBarcode } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { canManage, useMyRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  component: Dashboard,
  head: () => pageMeta("Dashboard — Bazaar POS", "Review store activity, sales and business metrics."),
});

function indiaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function indiaRange(day: string) {
  const start = new Date(`${day}T00:00:00+05:30`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86_400_000).toISOString() };
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function Dashboard() {
  const { data: roles } = useMyRoles();
  const storeId = useStoreId();
  const manager = canManage(roles);
  const todayKey = indiaToday();
  const [selectedDay, setSelectedDay] = useState(todayKey);
  const todayBounds = indiaRange(todayKey);
  const selectedBounds = indiaRange(selectedDay);
  const monthStart = new Date(`${todayKey.slice(0, 7)}-01T00:00:00+05:30`).toISOString();
  const yesterday = shiftDay(todayKey, -1);

  const todaySales = useQuery({
    queryKey: ["dash-today", storeId, todayKey],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("grand_total,status,bill_discount,created_at")
        .eq("store_id", storeId).in("status", ["completed", "credit"]).gte("created_at", todayBounds.start).lt("created_at", todayBounds.end);
      if (error) throw error;
      return data ?? [];
    },
  });
  const today = useMemo(() => {
    const rows = todaySales.data ?? [];
    const total = rows.reduce((sum, row) => sum + Number(row.grand_total), 0);
    return { total, count: rows.length, average: rows.length ? total / rows.length : 0, discounts: rows.reduce((sum, row) => sum + Number(row.bill_discount ?? 0), 0) };
  }, [todaySales.data]);

  const month = useQuery({
    queryKey: ["dash-month", storeId, todayKey.slice(0, 7)],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("grand_total")
        .eq("store_id", storeId).in("status", ["completed", "credit"]).gte("created_at", monthStart);
      if (error) throw error;
      return { total: (data ?? []).reduce((sum, row) => sum + Number(row.grand_total), 0), count: data?.length ?? 0 };
    },
  });

  const moneyOut = useQuery({
    queryKey: ["dash-moneyout", storeId, todayKey],
    queryFn: async () => {
      const [purchase, storeProducts] = await Promise.all([
        supabase.from("purchase_entries").select("total").eq("store_id", storeId).gte("created_at", todayBounds.start).lt("created_at", todayBounds.end),
        supabase.from("products").select("id").eq("store_id", storeId),
      ]);
      if (purchase.error) throw purchase.error;
      if (storeProducts.error) throw storeProducts.error;
      const productIds = (storeProducts.data ?? []).map((product) => product.id);
      const [damage, returns] = productIds.length ? await Promise.all([
        supabase.from("damaged_products").select("loss_value").in("product_id", productIds).gte("created_at", todayBounds.start).lt("created_at", todayBounds.end),
        supabase.from("product_returns").select("refund_amount").in("product_id", productIds).gte("created_at", todayBounds.start).lt("created_at", todayBounds.end),
      ]) : [{ data: [], error: null }, { data: [], error: null }];
      if (damage.error) throw damage.error;
      if (returns.error) throw returns.error;
      const purchaseTotal = (purchase.data ?? []).reduce((sum, row) => sum + Number(row.total ?? 0), 0);
      const damageTotal = (damage.data ?? []).reduce((sum, row) => sum + Number(row.loss_value ?? 0), 0);
      const returnTotal = (returns.data ?? []).reduce((sum, row) => sum + Number(row.refund_amount ?? 0), 0);
      return { purchase: purchaseTotal, damage: damageTotal, returns: returnTotal, total: purchaseTotal + damageTotal + returnTotal };
    },
  });

  const lowStockCount = useQuery({
    queryKey: ["dash-low-count", storeId],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("stock_qty,min_qty").eq("store_id", storeId).eq("is_active", true);
      if (error) throw error;
      return (data ?? []).filter((product) => Number(product.stock_qty) <= Number(product.min_qty) && Number(product.min_qty) > 0).length;
    },
    refetchInterval: 2 * 60 * 60 * 1000,
  });

  const rushSales = useQuery({
    queryKey: ["dash-rush-hour", storeId, selectedDay],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("created_at")
        .eq("store_id", storeId).in("status", ["completed", "credit"]).gte("created_at", selectedBounds.start).lt("created_at", selectedBounds.end);
      if (error) throw error;
      return data ?? [];
    },
  });
  const rushSeries = useMemo(() => {
    const counts = Array.from({ length: 24 }, (_, hour) => ({ hour, bills: 0, label: hour === 0 ? "12 AM" : hour < 12 ? `${hour} AM` : hour === 12 ? "12 PM" : `${hour - 12} PM` }));
    for (const sale of rushSales.data ?? []) {
      const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date(sale.created_at)));
      if (Number.isFinite(hour) && counts[hour]) counts[hour].bills += 1;
    }
    return counts;
  }, [rushSales.data]);

  const trendStart = new Date();
  trendStart.setDate(trendStart.getDate() - 29);
  trendStart.setHours(0, 0, 0, 0);
  const trend = useQuery({
    enabled: manager,
    queryKey: ["dash-trend-30d", storeId],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("grand_total,created_at,sale_items(name,line_total)")
        .eq("store_id", storeId).in("status", ["completed", "credit"]).gte("created_at", trendStart.toISOString());
      if (error) throw error;
      return data ?? [];
    },
  });
  const trendSeries = useMemo(() => {
    const rows = trend.data ?? [];
    const map = new Map<string, number>();
    for (let index = 0; index < 30; index += 1) {
      const date = new Date(trendStart); date.setDate(date.getDate() + index);
      map.set(date.toISOString().slice(0, 10), 0);
    }
    for (const row of rows) {
      const key = new Date(row.created_at).toISOString().slice(0, 10);
      map.set(key, (map.get(key) ?? 0) + Number(row.grand_total));
    }
    return Array.from(map.entries()).map(([date, total]) => ({ date: date.slice(5), total: Math.round(total) }));
  }, [trend.data]);
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number }>();
    for (const sale of trend.data ?? []) {
      for (const item of (sale.sale_items ?? []) as Array<{ name: string; line_total: number | string }>) {
        const row = map.get(item.name) ?? { name: item.name, revenue: 0 };
        row.revenue += Number(item.line_total);
        map.set(item.name, row);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  }, [trend.data]);

  const damageProducts = useQuery({
    queryKey: ["dash-daily-leakage", storeId, todayKey],
    queryFn: async () => {
      const { data: productRows, error: productError } = await supabase.from("products").select("id").eq("store_id", storeId);
      if (productError) throw productError;
      const ids = (productRows ?? []).map((product) => product.id);
      if (!ids.length) return 0;
      const { data, error } = await supabase.from("damaged_products").select("loss_value").in("product_id", ids).gte("created_at", todayBounds.start).lt("created_at", todayBounds.end);
      if (error) throw error;
      return (data ?? []).reduce((sum, row) => sum + Number(row.loss_value), 0);
    },
  });
  const yesterdayClose = useQuery({
    enabled: manager,
    queryKey: ["dash-yesterday-close", storeId, yesterday],
    queryFn: async () => {
      const { data, error } = await supabase.from("cash_closings").select("variance").eq("store_id", storeId).eq("business_date", yesterday).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const netToday = today.total - (moneyOut.data?.total ?? 0);
  return (
    <div className="p-4 lg:p-8 space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1><p className="text-sm text-muted-foreground">Store pulse · {todayKey}</p></div>
        <div className="flex gap-2 flex-wrap">
          <Button asChild variant="outline" className="h-11"><Link to="/alerts"><AlertTriangle className="size-4" /> Low stock{lowStockCount.data ? ` (${lowStockCount.data})` : ""}</Link></Button>
          <Button asChild size="lg" className="h-11"><Link to="/billing"><ScanBarcode className="size-4" /> Fast billing</Link></Button>
        </div>
      </div>

      <section className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3" aria-label="Quick actions">
        <Button asChild variant="outline" className="h-12 justify-start"><Link to="/day-book"><HandCoins className="size-4" /> Open cash register</Link></Button>
        <Button asChild variant="outline" className="h-12 justify-start"><Link to="/purchases"><PackageCheck className="size-4" /> New purchase entry</Link></Button>
        <Button asChild variant="outline" className="h-12 justify-start"><Link to="/alerts"><Boxes className="size-4" /> Low-stock re-order</Link></Button>
        <Button asChild variant="outline" className="h-12 justify-start"><Link to="/day-book"><ClipboardCheck className="size-4" /> EOD closing slip</Link></Button>
        <Button asChild variant="outline" className="h-12 justify-start"><Link to="/billing"><ScanBarcode className="size-4" /> Fast billing</Link></Button>
      </section>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <Stat icon={ArrowDownCircle} label="Gross sales today" value={inr(today.total)} sub={`${today.count} completed bills`} tone="primary" />
        <Stat icon={Receipt} label="Completed bills" value={String(today.count)} sub="Completed and credit bills" />
        <Stat icon={ArrowUpCircle} label="Average basket" value={inr(today.average)} sub="Gross sales ÷ completed bills" />
        <Stat icon={ArrowUpCircle} label="Money out today" value={inr(moneyOut.data?.total ?? 0)} sub={`Purchases ${inr(moneyOut.data?.purchase ?? 0)} · Loss ${inr(moneyOut.data?.damage ?? 0)} · Refunds ${inr(moneyOut.data?.returns ?? 0)}`} tone="warning" />
        <Stat icon={ArrowDownCircle} label="Net today" value={inr(netToday)} sub={netToday >= 0 ? "Positive" : "Negative"} />
        <Stat icon={Receipt} label="This month" value={inr(month.data?.total ?? 0)} sub={`${month.data?.count ?? 0} completed bills`} />
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <h2 className="font-semibold">Hourly rush · completed bills</h2>
            <Input aria-label="Rush-hour report date" type="date" className="w-40" value={selectedDay} max={todayKey} onChange={(event) => setSelectedDay(event.target.value)} />
          </div>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={rushSeries} margin={{ left: 0, right: 12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" interval={2} tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="bills" name="Bills" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4"><AlertTriangle className="size-5 text-warning" /><h2 className="font-semibold">Daily leakage</h2></div>
          <div className="divide-y">
            <div className="py-3 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Yesterday’s cash variance</span><strong className="tabular-nums">{manager ? (yesterdayClose.data ? inr(yesterdayClose.data.variance) : "No closing recorded") : "Manager view"}</strong></div>
            <div className="py-3 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Today’s damage / spoilage</span><strong className="tabular-nums">{inr(damageProducts.data ?? 0)}</strong></div>
            <div className="py-3 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Manual bill discounts</span><strong className="tabular-nums">{inr(today.discounts)}</strong></div>
          </div>
        </Card>
      </div>

      {manager && <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5"><h2 className="font-semibold mb-3">Sales · last 30 days</h2><div className="h-64"><ResponsiveContainer><LineChart data={trendSeries}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => inr(value)} /><Line type="monotone" dataKey="total" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div></Card>
        <Card className="p-5"><h2 className="font-semibold mb-3">Top products · 30 days</h2><div className="h-64"><ResponsiveContainer><BarChart data={topProducts}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={58} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => inr(value)} /><Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      </div>}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub: string; tone?: "primary" | "warning" }) {
  const toneBg = tone === "primary" ? "bg-primary text-primary-foreground" : tone === "warning" ? "bg-warning text-warning-foreground" : "bg-secondary text-secondary-foreground";
  return <Card className="p-5"><div className={`size-10 rounded-lg grid place-items-center ${toneBg}`}><Icon className="size-5" /></div><div className="mt-4 text-2xl font-semibold tabular-nums">{value}</div><div className="text-sm text-muted-foreground">{label}</div><div className="text-xs text-muted-foreground/70 mt-0.5 truncate">{sub}</div></Card>;
}