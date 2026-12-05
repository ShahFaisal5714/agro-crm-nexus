# Printable Dealer Ledger

## What will change
- Add a dedicated, print-ready dealer ledger view from the existing dealer credit history.
- Keep the current PDF ledger's company header, dealer name, totals, chronological entries, and running balances consistent.
- Show dates and saved quantities in their own table columns, with print-sized text and repeatable table headers.

## Technical details
- Reuse the existing ledger data and shared quantity/PKR helpers; do not change balance calculations or stored records.
- Add one focused print layout module and connect it to the existing “Print Ledger” action.
- Verify the print output and run the existing dealer-balance tests.
