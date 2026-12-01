# Device QA checklist (do once, on a real phone)
Tick each item. Note the result of anything that fails (screenshot + what you expected).

## Connect & Sheet
- [ ] Create from template works; Sheet appears in Drive; Sheet Doctor says Matches.
- [ ] In Google Sheets: tabs Dashboard, Transactions, Accounts, Budget, Summary, Investments, Goals, Loans, Recurring, Settings exist; hidden `_App` sheet present (right-click a tab -> hidden sheets).
- [ ] Dropdowns work in Transactions (Type, Account, Category, Payment Method) and the Dashboard charts show.
- [ ] Connect-by-URL works with the same Sheet after signing out and in again.
- [ ] Close the app 8+ days later: still signed in (or re-login prompt is clean).

## Transactions
- [ ] Add Expense / Income / Transfer / Investment; each appears in the Sheet Transactions tab with the right columns, and account balances change correctly.
- [ ] Leave Category on Auto and type a note like "Pathao ride": the Sheet's Final Category column and the app agree.
- [ ] Edit an entry in the app -> Sheet row changes. Edit the same row in the Sheet -> app shows it after pull-to-refresh.
- [ ] Delete shows Undo; Undo restores it. Duplicate works.
- [ ] Turn on airplane mode, add 2 transactions, turn it off: they sync once, no duplicates.
- [ ] Edit a row in the Sheet while the app has it open, then save in the app: you get a conflict message, not silent overwrite.
- [ ] Quick entry: "bkash 450 pathao", "salary 85k bank", "transfer 5000 bank primary to bkash". Paste an SMS from bKash/Nagad: draft looks right.
- [ ] Quick templates chips (from Recurring) fill the form.

## Plan
- [ ] Budgets: set a budget, go over it: status turns Warning then EXCEEDED, matches the Sheet's Budget tab.
- [ ] Periodic & regular costs: add "Card annual fee" (Yearly) and "Account maintenance fee" (Quarterly, category Bank Charges & Fees). Next due, monthly set-aside and "hold now" match the Sheet's Recurring columns M-N. Park money creates a Transfer.
- [ ] Regular cost (weekly commute pass) "Log" button pre-fills an expense.
- [ ] Investments: add a DPS and an FDR; values match the Sheet's Investments tab (small rounding is ok).
- [ ] Loans: EMI and outstanding match the Sheet's Loans tab.
- [ ] Goals: add one; required-per-month matches the Sheet. Emergency fund saves from Settings.
- [ ] Accounts: add/edit/delete; Reconcile writes Actual Balance + date on the Accounts tab and the status changes.

## Reports & Insights
- [ ] Month/Quarter/Year/Fiscal/90-day switch correctly; fiscal year runs Jul-Jun. Totals equal the Sheet's Summary tab for the same year.
- [ ] Tap a category in the donut list -> Activity filtered to it. Export CSV opens the share sheet.
- [ ] Insights: Safe-to-spend, forecast, health score, what-if all render without errors.

## Settings & security
- [ ] Theme (light/dark/AMOLED), accent, compact, lakh/crore, Bangla digits, hide amounts all apply instantly.
- [ ] App lock: leave the app 30s, return -> asked to unlock. App-switcher preview is blank.
- [ ] Sheet rules save to Settings!O5:O10 in the Sheet.
- [ ] Sign out revokes access; signing in again works.

## Edge cases
- [ ] Fill a table to capacity (e.g. 12 accounts): friendly "No free rows" message.
- [ ] Very long note / Bangla text in a note saves and shows correctly.
- [ ] Slow network: no frozen screens; errors show as toasts.
