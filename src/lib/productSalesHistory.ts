export interface ProductSalesHistoryEntry {
  status: string;
  source?: string;
  quantity: number;
  total: number;
  dealer_name: string;
}

export const isDeletedInvoiceHistoryEntry = (entry: ProductSalesHistoryEntry) =>
  entry.status === "deleted";

export const isReturnHistoryEntry = (entry: ProductSalesHistoryEntry) =>
  !isDeletedInvoiceHistoryEntry(entry) &&
  (entry.source === "sales_return" || entry.status === "cancelled");

export const summarizeProductSalesHistory = (entries: ProductSalesHistoryEntry[]) => {
  const summary = entries.reduce(
    (result, entry) => {
      if (isDeletedInvoiceHistoryEntry(entry)) return result;

      const direction = isReturnHistoryEntry(entry) ? -1 : 1;
      result.netQuantity += direction * entry.quantity;
      result.netRevenue += direction * entry.total;
      result.customers.add(entry.dealer_name);
      return result;
    },
    { netQuantity: 0, netRevenue: 0, customers: new Set<string>() },
  );

  return {
    netQuantity: summary.netQuantity,
    netRevenue: summary.netRevenue,
    uniqueCustomers: summary.customers.size,
  };
};