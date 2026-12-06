export type BillMathLine = { unit_price: number; qty: number; tax_pct: number; discount: number };

export function calculateBillTotals(lines: BillMathLine[], requestedBillDiscount: number) {
  const subtotal = lines.reduce((sum, line) => sum + line.unit_price * line.qty, 0);
  const lineDiscount = lines.reduce((sum, line) => sum + (line.qty < 0 ? 0 : Math.max(0, line.discount)), 0);
  const taxableBase = lines.reduce((sum, line) => {
    const amount = line.unit_price * line.qty;
    return sum + (amount < 0 ? amount : Math.max(0, amount - line.discount));
  }, 0);
  const taxTotal = lines.reduce((sum, line) => {
    const amount = line.unit_price * line.qty;
    const base = amount < 0 ? amount : Math.max(0, amount - line.discount);
    return sum + base * (line.tax_pct / 100);
  }, 0);
  const billDiscount = Math.min(Math.max(0, requestedBillDiscount), Math.max(0, taxableBase + taxTotal));
  const grand = Math.max(0, taxableBase + taxTotal - billDiscount);
  return { subtotal, lineDisc: lineDiscount, taxTotal, billDisc: billDiscount, grand };
}

export function toggleReturnQuantity(qty: number): number {
  return qty < 0 ? Math.abs(qty) : -Math.abs(qty);
}

export function sellingPriceForMargin(cost: number, marginPct: number): number {
  return Math.round(cost * (1 + marginPct / 100) * 100) / 100;
}

export function expectedDrawerCash(values: { opening: number; cashSales: number; cashCollections: number; cashExpenses: number; manualPayouts: number; cashDrops: number }): number {
  return values.opening + values.cashSales + values.cashCollections - values.cashExpenses - values.manualPayouts - values.cashDrops;
}

export type SupplierDiscountLine = { qty: number; rate: number; itemDiscount: number };
export type SupplierDiscountMode = "fixed" | "percent";

/** Allocates an invoice-level discount after each line's item discount, without exceeding line value. */
export function calculateSupplierDiscounts(lines: SupplierDiscountLine[], mode: SupplierDiscountMode, input: number) {
  const bases = lines.map((line) => {
    const gross = Math.max(0, Number(line.qty) * Number(line.rate));
    const itemDiscount = Math.min(gross, Math.max(0, Number(line.itemDiscount) || 0));
    return { gross, itemDiscount, invoiceBase: Math.max(0, gross - itemDiscount), qty: Math.max(0, Number(line.qty) || 0) };
  });
  const invoiceBaseTotal = Math.round(bases.reduce((sum, line) => sum + line.invoiceBase, 0) * 100) / 100;
  const requested = mode === "percent"
    ? Math.round(invoiceBaseTotal * Math.min(100, Math.max(0, Number(input) || 0))) / 100
    : Math.round(Math.max(0, Number(input) || 0) * 100) / 100;
  const invoiceDiscount = Math.min(invoiceBaseTotal, requested);
  let allocated = 0;
  const results = bases.map((line, index) => {
    const invoiceDiscountAllocated = index === bases.length - 1
      ? Math.round((invoiceDiscount - allocated) * 100) / 100
      : invoiceBaseTotal > 0 ? Math.round(invoiceDiscount * line.invoiceBase / invoiceBaseTotal * 100) / 100 : 0;
    allocated += invoiceDiscountAllocated;
    const finalBase = Math.max(0, Math.round((line.invoiceBase - invoiceDiscountAllocated) * 100) / 100);
    return {
      itemDiscount: line.itemDiscount,
      invoiceDiscountAllocated,
      finalBase,
      effectiveRate: line.qty > 0 ? Math.round((finalBase / line.qty) * 10_000) / 10_000 : 0,
    };
  });
  return {
    invoiceDiscount: Math.round(invoiceDiscount * 100) / 100,
    itemDiscountTotal: Math.round(bases.reduce((sum, line) => sum + line.itemDiscount, 0) * 100) / 100,
    lines: results,
  };
}

/** Convert an expiry entry such as 08/27 into the last day of that month. */
export function expiryMonthToDate(value: string): string | null {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells;
}

export function parseCatalogCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvRow(lines[0]).map((header) => header.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const values = parseCsvRow(line);
    return Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? "").trim()]));
  });
}

export function toCatalogCsv(products: Array<Record<string, unknown>>, columns: string[]): string {
  const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [columns.join(","), ...products.map((product) => columns.map((column) => quote(product[column] ?? "")).join(","))].join("\r\n");
}