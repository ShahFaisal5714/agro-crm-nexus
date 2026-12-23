import { describe, expect, it } from "vitest";
import { summarizeProductSalesHistory } from "./productSalesHistory";

describe("summarizeProductSalesHistory", () => {
  it("keeps deleted invoices in history without including them in live sale totals", () => {
    const summary = summarizeProductSalesHistory([
      { status: "paid", quantity: 20, total: 14_000, dealer_name: "Shah Faisal" },
      { status: "deleted", quantity: 5, total: 3_500, dealer_name: "Archived Dealer" },
      { status: "cancelled", source: "sales_return", quantity: 2, total: 1_400, dealer_name: "Shah Faisal" },
    ]);

    expect(summary).toEqual({ netQuantity: 18, netRevenue: 12_600, uniqueCustomers: 1 });
  });
});