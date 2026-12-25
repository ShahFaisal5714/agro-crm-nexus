export const CASH_INFLOW_TYPES = [
  "manual_add",
  "dealer_payment",
  "sale_cash",
  "sales_payment",
  "policy_payment",
] as const;

export const isCashInflow = (type: string) =>
  CASH_INFLOW_TYPES.some((inflowType) => inflowType === type);

export const groupCashTransactions = <T extends { transaction_type: string }>(
  transactions: T[],
) => {
  const inflows = transactions.filter((transaction) => isCashInflow(transaction.transaction_type));
  const outflows = transactions.filter((transaction) => !isCashInflow(transaction.transaction_type));

  return [
    { key: "inflow" as const, label: "Money In", transactions: inflows },
    { key: "outflow" as const, label: "Money Out", transactions: outflows },
  ].filter((group) => group.transactions.length > 0);
};