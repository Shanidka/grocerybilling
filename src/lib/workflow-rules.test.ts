// @ts-ignore bun built-in test runner (run: bun test ./src/lib/workflow-rules.test.ts)
import { describe, expect, it } from "bun:test";
import { parseScaleBarcode } from "./shop-settings";
import { calculateBillTotals, expectedDrawerCash, expiryMonthToDate, parseCatalogCsv, sellingPriceForMargin, toggleReturnQuantity } from "./workflow-rules";

describe("scale labels", () => {
  it("decodes 20 and 99 labels as a product prefix and five-digit value", () => {
    expect(parseScaleBarcode("2012345012500")).toEqual({ prefix: "2012345", value: 1250 });
    expect(parseScaleBarcode("9912345012500")).toEqual({ prefix: "9912345", value: 1250 });
    expect(parseScaleBarcode("1012345012500")).toBeNull();
  });
});

describe("billing return math", () => {
  it("deducts a negative return quantity and its tax from the bill", () => {
    expect(calculateBillTotals([
      { unit_price: 100, qty: 1, tax_pct: 5, discount: 0 },
      { unit_price: 40, qty: -1, tax_pct: 5, discount: 0 },
    ], 0)).toEqual({ subtotal: 60, lineDisc: 0, taxTotal: 3, billDisc: 0, grand: 63 });
    expect(toggleReturnQuantity(2)).toBe(-2);
    expect(toggleReturnQuantity(-2)).toBe(2);
  });
});

describe("purchase and catalog helpers", () => {
  it("turns MM/YY expiry into that month's final calendar day", () => {
    expect(expiryMonthToDate("08/27")).toBe("2027-08-31");
    expect(expiryMonthToDate("13/27")).toBeNull();
  });

  it("keeps the previous margin when a cost rises", () => {
    expect(sellingPriceForMargin(110, 10)).toBe(121);
  });

  it("parses quoted CSV commas and embedded quotes", () => {
    expect(parseCatalogCsv('name,barcode\n"Tea, green","A""B"')).toEqual([
      { name: "Tea, green", barcode: 'A"B' },
    ]);
  });
});

describe("cash drop reconciliation", () => {
  it("subtracts expenses, manual payouts, and recorded drops from expected drawer cash", () => {
    expect(expectedDrawerCash({ opening: 1000, cashSales: 2500, cashCollections: 200, cashExpenses: 300, manualPayouts: 50, cashDrops: 500 })).toBe(2850);
  });
});