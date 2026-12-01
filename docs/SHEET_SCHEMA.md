# Google Sheet contract - template v1.1.0
Template file: `assets/template/Finance_Tracker_Template.xlsx` (converted to a native Google Sheet on creation).
Colour code in the Sheet: blue-on-yellow = input, black = formula. Currency ৳. Dates are Sheet serial numbers (app writes RAW serials).

| Tab | Writable by app | Formula / read-only |
|---|---|---|
| **Transactions** (rows 2-5001) | A Date, B Type (Income/Expense/Transfer/Investment), C Account, D To Account (transfers), E Category (blank = auto), F Amount, G Payment Method, H Note, L Entry ID (app-assigned UUID) | I Final Category (keyword auto-categorisation), J Month, K Check |
| **Settings** | Categories A5:C39 (Category, Type, Monthly Budget) - Accounts E5:G16 (Name, Type Cash/Bank/Mobile Wallet, Opening) - Payment methods I5:I16 - Keywords K5:L104 (keyword -> category, LAST match wins) - Config O5:O10 (warn %, EF months, target savings rate, investment alert days, due alert days, reconcile tolerance) | - |
| **Accounts** | J5:J16 Actual balance, M5:M16 Last reconciled (rows mirror Settings accounts rows) | everything else (balances, status) |
| **Budget** | - | all (budget vs actual for the month chosen on Dashboard) |
| **Summary** | - | all (12-month table, category x month) |
| **Investments** (rows 14-33) | A Type (DPS/FDR/Sanchayapatra/Other), B Name, C Amount (principal or DPS monthly installment), D Tenure months, E Annual rate, F Start date, G Method (Simple/Compound/DPS), H Status (Active/Closed), I Tax % | J-S maturity, expected/net value, accrued, alert |
| **Goals** | B8 Emergency fund saved; goals A18:E32 (Goal, Target, Saved, Target date, Monthly planned) | everything else |
| **Loans** (rows 9-18) | A Name, B Lender, C Principal, D Rate, E Tenure months, F Start date | G-P EMI, outstanding, next due, status |
| **Recurring** (rows 9-38) | A Name, B Type (Income/Expense/Investment), C Amount, D Frequency (Weekly/Monthly/Quarterly/Half-yearly/Yearly), E Cycle date, F Account, G Category | H-N step, next due, status, monthly equivalent, months to due, **sinking-fund "should be set aside by now"** |
| **Dashboard** | C3 month, E3 year (optional, app may leave alone) | all |
| **_App** (hidden) | key/value rows from row 2: template_name, template_version, then app-synced settings (`pref.*` keys, rows 6+) | - |

## Money model
Transfer = move between own accounts (not income/expense). Investment = money into DPS/FDR/etc. (reduces account, not an expense; negative amount = cash-in/redemption, interest logged as Income "Investment Returns").
Account balance = opening + income - expenses - investments + transfers in - transfers out. Net worth = account balances + active investments' current value - loan outstanding.

## Capacity
5,000 transactions, 35 categories, 12 accounts, 12 payment methods, 100 keywords, 20 investments, 15 goals, 10 loans, 30 recurring items. When a table is full the app must show "Sheet Doctor > Expand capacity" (Phase 8) - never fail silently.

## Concurrency
Rows are identified by Entry ID (transactions) or row number (others). Before update/delete the app re-reads the row; if it changed -> ConflictError -> user chooses keep mine / keep Sheet's.
