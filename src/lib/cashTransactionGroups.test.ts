import { describe, expect, it } from "vitest";
import { groupCashTransactions, isCashInflow } from "./cashTransactionGroups";

describe("cash transaction grouping", () => {
  it("groups money in and money out while preserving each transaction date and order", () => {
    const transactions = [
      { id: "1", transaction_type: "manual_add", transaction_date: "2026-12-25" },
      { id: "2", transaction_type: "expense", transaction_date: "2026-12-24" },
      { id: "3", transaction_type: "dealer_payment", transaction_date: "2026-12-23" },
    ];

    expect(groupCashTransactions(transactions)).toEqual([
      {
        key: "inflow",
        label: "Money In",
        transactions: [transactions[0], transactions[2]],
      },
      {
        key: "outflow",
        label: "Money Out",
        transactions: [transactions[1]],
      },
    ]);
  });

  it("classifies cash sale and payment inflows consistently", () => {
    expect(isCashInflow("sale_cash")).toBe(true);
    expect(isCashInflow("sales_payment")).toBe(true);
    expect(isCashInflow("supplier_payment")).toBe(false);
  });
});