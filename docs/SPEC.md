> **Note:** this is the full product vision. What is actually built vs still planned is tracked in `docs/DEVELOPER_GUIDE.md` (section 2).

# FinTrack - product spec
Goal: the most useful, most polished personal-finance app that is *just a window onto your own Google Sheet*.

## Pillars
1. **Zero lock-in:** same Sheet works with or without the app. Sheet Doctor validates/repairs/migrates the layout.
2. **Private by design:** no server; tokens in Keychain/Keystore; optional biometric lock, blur-on-background, hide-amounts mode.
3. **Offline-first, instant:** local queue, optimistic UI, background sync, conflict resolution.
4. **Built for Bangladesh:** BDT, lakh/crore grouping, bKash/Nagad/Rocket accounts, DPS/FDR/Sanchayapatra, July-June fiscal year, Bangla language + digits option.

## Core features (every section: view, add, edit, delete)
Transactions (multi per day, search, filters, bulk edit/delete, duplicate, undo) - Accounts (balances, transfers, reconciliation wizard) - Budgets (per category, warning/exceeded) - Recurring - Investments - Loans/EMI - Goals + emergency fund - Settings tables (categories, accounts, payment methods, keywords) - Connect/Create Sheet.

## Scenario features (requested)
- **Regular repeated costs (commute etc.):** Recurring items + *Quick templates*: one-tap add for repeating expenses ("Metro Rail weekly pass 750", "Office bus"), per-template monthly cost, price-change detection ("fare rose 12%"), and optional "auto-post when due" (user confirms in a daily inbox, never silent).
- **Periodic charges (bank fees yearly/quarterly, insurance, card annual fee):** category *Bank Charges & Fees* (+ *Commute (Regular)*) exist in the template. **Periodic Costs Planner** screen shows each quarterly/half-yearly/yearly item, next due, monthly set-aside, "should have set aside by now" (Recurring col N), total sinking fund, and a "park money" action that records a Transfer to a chosen savings account.

## Standout features (not common in trackers)
1. **Safe-to-Spend today:** balance of spendable accounts - bills due before next income - sinking-fund target - goal contributions, divided by days to next income.
2. **Cash-flow forecast (30/60/90 days):** from Recurring + loan EMIs + investment maturities + average spend; warns per account before it would go negative.
3. **Sheet Doctor:** schema check, repair missing tabs/headers, expand capacity, migrate template versions, detect hand-edited rows needing attention (Check column).
4. **Natural-language + SMS quick add:** "bkash 450 pathao" or paste a bKash/Nagad/Rocket/bank SMS -> parsed fully on-device into a draft transaction (no cloud AI).
5. **Financial health score (0-100)** with explainable parts: savings rate, emergency-fund coverage, debt-to-income, budget adherence, investment ratio, plus "next best action".
6. **Investment maturity ladder:** timeline of DPS/FDR/Sanchayapatra maturities with net-of-tax value and renew/reinvest prompts.
7. **What-if simulator:** change savings, EMI, budget or investment and see goal dates, net worth and emergency-fund impact.
8. **Anomaly + duplicate detection** (local): unusual amount for category, double-entry within minutes, missing recurring payment.
9. **Statement import (CSV)** with dedupe and rule-based categorisation; reconciliation by swiping matches.
10. **Share-safe reports:** PDF/PNG with amounts optionally masked.

## Reports centre
Monthly / quarterly / yearly / **fiscal-year (Jul-Jun)** / custom range. Income vs expense, savings-rate trend, net-worth timeline, category trend + month-over-month change, top merchants (by note), spend heatmap calendar, weekday/time patterns, payment-method mix, account flow (Sankey-style income -> accounts -> categories), budget adherence history, recurring vs variable split, EMI/debt-to-income, investment performance & maturities, tax-style summary (interest earned, tax deducted), year-in-review. Export CSV/XLSX/PDF.

## Settings & customisation
Theme/accent/density/AMOLED, home layout editor, number format (lakh/crore), currency symbol, language (English/Bangla), week & fiscal-year start, default account/payment method, notification schedule (due, maturity, budget, weekly digest, forgot-to-log), app lock (biometric + PIN, auto-lock timer, blur in switcher), hide balances, data (Sheet info, switch/disconnect sheet, export, wipe local cache), preferences synced via hidden `_App` sheet.

## Navigation
Tabs: Home - Transactions - Plan (Budgets, Recurring, Periodic Costs, Goals, Loans, Investments) - Reports - More (Accounts, Settings, Sheet Doctor). Global "+" opens Add sheet.
