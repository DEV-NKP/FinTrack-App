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

## Added in this release
**Sign-in and Sheet reuse**
- [ ] Sign out (Settings), then Continue with Google with the same account: it resumes the SAME Sheet (check there is only one in Drive).
- [ ] Clear the app's data (phone Settings > Apps > FinTrack > Storage), reinstall-like start, sign in again: the app finds your Sheet in Drive instead of offering to create one.
- [ ] With no Sheet in Drive, you are asked before a new one is created.
- [ ] After a week (or revoke access at myaccount.google.com/permissions then reopen) the "Welcome back" screen appears; signing in resumes with no new Sheet.
- [ ] Sign in with a different Google account while expired: you are warned it is a different account.
**Look and feel**
- [ ] Every screen (including sign-in and wizard) is dark by default; Light, Auto and Black work from Settings; accent colours apply.
- [ ] No emoji anywhere; category, account and payment icons look right; text size Large/Extra large does not cut off text.
- [ ] Simple mode: tabs reduce, big buttons on Home, advanced pages hidden from More but reachable via search.
**Search and pages**
- [ ] Search icon on every page; "salary" opens Income, "bank charge" opens Periodic costs, "notification" opens Alerts; transactions and accounts are found.
- [ ] Income page: add a salary item, see Expected, Next payday on Home, and Received after you record income with note "Salary".
- [ ] Calendar shows pay days, bills, EMIs, maturities; Net worth adds up.
**Alerts**
- [ ] Turn notifications on, grant permission, send the test notification.
- [ ] Create "Cash goes below" an amount above the balance: you get one notification, not repeats. Raise the balance above it then lower it again: it notifies again.
- [ ] Bill reminder arrives 2 days before a due item (set a bill due in 2-3 days).
- [ ] Close the app, change nothing, wait about an hour with the phone idle: no crash (background check is best effort).
**Data safety**
- [ ] Rename an account used by transactions: you are offered "Update everywhere", and old rows change in the Sheet.
- [ ] Delete a used category: warning shows the count.
- [ ] Offline: add 2 entries, close the app, reopen offline: both still show; online: they sync once.
- [ ] Edit the same entry in the Sheet and the app offline: Sync status offers Keep mine / Keep Sheet's.
- [ ] Settings > Delete data on this phone and sign out: app returns to sign-in; Sheet still exists in Drive.
- [ ] Privacy screen on: recent-apps preview is blank and screenshots are blocked.
