import { format } from "date-fns";
import { DealerCredit, DealerPayment } from "@/hooks/useDealerCredits";
import { formatCurrency } from "@/lib/utils";
import { getDealerCreditQuantity, roundPKR } from "@/lib/dealerBalance";
import logo from "@/assets/logo.png";

interface LedgerEntry {
  date: string;
  description: string;
  quantity: number | null;
  debit: number;
  credit: number;
  balance: number;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });

export const generateDealerLedgerPDF = (
  dealerName: string,
  credits: DealerCredit[],
  payments: DealerPayment[],
  totalCredit: number,
  totalPaid: number,
  remaining: number,
  mode: "download" | "print" = "download"
) => {
  const rawEntries = [
    ...credits.map((credit) => {
      const productDetails = credit.products
        ? [
            credit.products.name,
            credit.products.sku ? `Batch: ${credit.products.sku}` : "",
            credit.products.pack_size ? `Pack: ${credit.products.pack_size}` : "",
          ]
            .filter(Boolean)
            .join(" | ")
        : "";
      const description = ["Credit", productDetails, credit.description]
        .filter(Boolean)
        .join(" — ");

      return {
        date: credit.credit_date,
        description,
        quantity: getDealerCreditQuantity(credit.quantity),
        debit: credit.amount,
        credit: 0,
        sortKey: new Date(credit.credit_date).getTime(),
      };
    }),
    ...payments.map((payment) => {
      const description = [
        `Payment (${payment.payment_method.replace("_", " ")})`,
        payment.reference_number ? `Ref: ${payment.reference_number}` : "",
        payment.notes || "",
      ]
        .filter(Boolean)
        .join(" | ");

      return {
        date: payment.payment_date,
        description,
        quantity: null,
        debit: 0,
        credit: payment.amount,
        sortKey: new Date(payment.payment_date).getTime(),
      };
    }),
  ].sort((a, b) => a.sortKey - b.sortKey);

  let runningBalance = 0;
  const entries: LedgerEntry[] = rawEntries.map((entry) => {
    runningBalance = roundPKR(runningBalance + entry.debit - entry.credit);
    return {
      date: entry.date,
      description: entry.description,
      quantity: entry.quantity,
      debit: entry.debit,
      credit: entry.credit,
      balance: runningBalance,
    };
  });

  const safeDealerName = escapeHtml(dealerName);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Account Ledger | ${safeDealerName}</title>
  <style>
    * { box-sizing: border-box; }
    @page { size: A4 landscape; margin: 12mm; }
    body { margin: 0; padding: 28px; color: #1a1a1a; font-family: Arial, Helvetica, sans-serif; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 3px solid #16a34a; padding-bottom: 14px; margin-bottom: 18px; }
    .company { display: flex; align-items: center; gap: 12px; }
    .company-logo { width: 48px; height: 48px; object-fit: contain; }
    .company-name { font-size: 22px; font-weight: 700; color: #16803c; }
    .company-sub { margin-top: 2px; font-size: 11px; color: #555; }
    .doc-info { text-align: right; }
    .doc-title { font-size: 18px; font-weight: 700; color: #222; text-transform: uppercase; }
    .doc-date { margin-top: 5px; font-size: 11px; color: #555; }
    .dealer-info { padding: 10px 14px; margin-bottom: 16px; border: 1px solid #cfd8cf; background: #f7faf7; }
    .dealer-label { margin-bottom: 3px; color: #555; font-size: 10px; text-transform: uppercase; }
    .dealer-name { font-size: 16px; font-weight: 700; }
    .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
    .summary-card { min-width: 0; padding: 10px 12px; border: 1px solid #d5d9de; }
    .summary-card.debit { border-left: 4px solid #c2410c; }
    .summary-card.credit { border-left: 4px solid #16803c; }
    .summary-card.balance { border-left: 4px solid ${remaining > 0 ? "#c2410c" : "#16803c"}; }
    .summary-label { color: #444; font-size: 10px; font-weight: 700; text-transform: uppercase; }
    .summary-value { margin-top: 4px; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .summary-value.debit { color: #9a3412; }
    .summary-value.credit { color: #166534; }
    .summary-value.balance { color: ${remaining > 0 ? "#9a3412" : "#166534"}; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    thead { display: table-header-group; }
    th { padding: 8px 7px; color: #fff; background: #263445; font-size: 10px; font-weight: 700; text-align: left; text-transform: uppercase; }
    td { padding: 7px; border-bottom: 1px solid #dfe3e8; font-size: 11px; line-height: 1.35; vertical-align: top; overflow-wrap: anywhere; }
    th.date, td.date { width: 12%; white-space: nowrap; }
    th.description, td.description { width: 37%; }
    th.quantity, td.quantity { width: 8%; text-align: center; }
    th.amount, td.amount { width: 14%; text-align: right; }
    th.balance, td.balance { width: 15%; text-align: right; }
    td.date, td.quantity, td.amount, td.balance { font-variant-numeric: tabular-nums; }
    td.date, td.quantity { font-weight: 600; }
    td.amount { white-space: nowrap; font-weight: 700; }
    .debit-cell { color: #111; }
    .credit-cell { color: #111; }
    .balance-cell { font-weight: 700; white-space: nowrap; }
    .opening-row td { color: #222; font-weight: 700; background: #f5f7f9; }
    .total-row td { border-top: 2px solid #263445; background: #edf1f5; font-size: 11px; font-weight: 700; }
    .footer { display: flex; justify-content: space-between; gap: 16px; margin-top: 22px; padding-top: 10px; border-top: 1px solid #cfd4da; color: #555; font-size: 10px; }
    @media print {
      body { padding: 0; font-size: 10.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .header { page-break-after: avoid; }
      .summary-grid { page-break-inside: avoid; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      th { font-size: 9.5pt; padding: 7px 6px; }
      td { font-size: 10.5pt; padding: 7px 6px; }
      td.date, td.quantity, td.amount, td.balance { font-size: 10.5pt; }
      .summary-value { font-size: 14pt; }
      .footer { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="company">
      <img class="company-logo" src="${logo}" alt="Agraicy logo" />
      <div>
        <div class="company-name">Agraicy</div>
        <div class="company-sub">Life Sciences</div>
      </div>
    </div>
    <div class="doc-info">
      <div class="doc-title">Account Ledger</div>
      <div class="doc-date">Generated: ${format(new Date(), "dd MMM yyyy, hh:mm a")}</div>
    </div>
  </header>

  <section class="dealer-info">
    <div class="dealer-label">Dealer account</div>
    <div class="dealer-name">${safeDealerName}</div>
  </section>

  <section class="summary-grid" aria-label="Ledger totals">
    <div class="summary-card debit">
      <div class="summary-label">Total Credit (Debit)</div>
      <div class="summary-value debit">${formatCurrency(totalCredit)}</div>
    </div>
    <div class="summary-card credit">
      <div class="summary-label">Total Paid (Credit)</div>
      <div class="summary-value credit">${formatCurrency(totalPaid)}</div>
    </div>
    <div class="summary-card balance">
      <div class="summary-label">Outstanding Balance</div>
      <div class="summary-value balance">${formatCurrency(remaining)}</div>
    </div>
  </section>

  <table>
    <thead>
      <tr>
        <th class="date">Date</th>
        <th class="description">Description</th>
        <th class="quantity">Qty</th>
        <th class="amount">Debit (PKR)</th>
        <th class="amount">Credit (PKR)</th>
        <th class="balance">Balance (PKR)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="opening-row">
        <td class="date">—</td>
        <td class="description">Opening Balance</td>
        <td class="quantity">—</td>
        <td class="amount">—</td>
        <td class="amount">—</td>
        <td class="balance balance-cell">${formatCurrency(0)}</td>
      </tr>
      ${entries
        .map(
          (entry) => `
      <tr>
        <td class="date">${format(new Date(entry.date), "dd MMM yyyy")}</td>
        <td class="description">${escapeHtml(entry.description)}</td>
        <td class="quantity">${entry.quantity === null ? "—" : entry.quantity}</td>
        <td class="amount debit-cell">${entry.debit > 0 ? formatCurrency(entry.debit) : "—"}</td>
        <td class="amount credit-cell">${entry.credit > 0 ? formatCurrency(entry.credit) : "—"}</td>
        <td class="balance balance-cell">${formatCurrency(entry.balance)}</td>
      </tr>`
        )
        .join("")}
      <tr class="total-row">
        <td class="date">—</td>
        <td class="description">TOTAL</td>
        <td class="quantity">—</td>
        <td class="amount debit-cell">${formatCurrency(totalCredit)}</td>
        <td class="amount credit-cell">${formatCurrency(totalPaid)}</td>
        <td class="balance balance-cell">${formatCurrency(remaining)}</td>
      </tr>
    </tbody>
  </table>

  <footer class="footer">
    <div>Agraicy Life Sciences — Dealer Ledger Statement</div>
    <div>This is a computer-generated document. No signature required.</div>
  </footer>
</body>
</html>`;

  if (mode === "print") {
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.addEventListener(
        "load",
        () => {
          printWindow.focus();
          printWindow.print();
        },
        { once: true }
      );
      printWindow.document.write(html);
      printWindow.document.close();
    }
    return;
  }

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${dealerName.replace(/\s+/g, "_")}_ledger_${format(new Date(), "yyyy-MM-dd")}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};