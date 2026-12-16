# Update 6 (Dec 2026)

| Request | What was done |
|---|---|
| Quick entry, Bangla and voice | **Quick entry** page (and a bar in Add): type or speak "lunch 250 bKash", "tea 20, lunch 250", "রিকশা ৫০ ক্যাশ". Dates (yesterday, 3 days ago, 5 dec, last friday), amounts (1.5k, 2 lakh, 100+50), accounts, payment methods and categories are picked up, shown for checking, and saved in one tap. Works offline. Voice uses the phone's speech service (English or Bangla). |
| 90-day cash forecast | **Cash forecast** page and Home card. Salary, bills, EMIs, goal savings, DPS instalments, FDR payouts and unconfirmed dues are added to your cash, with a daily allowance for everyday spending learned from your history. Expected and cautious lines, **the day your balance may run low**, a safe daily spend, month-by-month totals. |
| Investment ideas | From the forecast: emergency fund first, then a lump sum for an FDR (using the rate of your own FDRs) and a monthly DPS, which maturing FDRs are safe to renew, and idle cash. Nothing is suggested while a shortfall is coming. Planning only, not advice. |
| Recaps and year in review | Weekly and monthly recap notifications (day and time are yours to choose), a **Recaps** page with a Year in Review (best month, biggest expense, no-spend streak...), shareable as PDF. |
| Tax-year report and Excel | **Income tax estimate** (optional feature): July-June income year, income by head, salary exemption, slabs, rebate, minimum tax, tax paid. PDF report and **Excel workbook** (summary, tables, formulas). Reports also export to Excel now. |
| Zakat (optional feature) | Nisab from silver or gold price, 2.5% on zakatable wealth, zakat date with next-year reminder, zakat given so far, record a payment, PDF and Excel. Tax and Zakat are separate switches in Settings, Features. |
| Runs while the app is closed | A background job (about hourly) records automatic payments, sends due reminders, recaps and low-balance warnings. Switch in Settings. |
| Two phones, duplicates | A short lock in the Sheet, a check of the Entry ID column before every append, and an automatic cleaner that removes extra copies of automatic entries. |
| Big Sheets | The app opens from a saved copy and downloads again only when Google says the Sheet changed; adding entries no longer reads the whole table; the Activity list shows entries in pages. |
| Screen tests | 14 screen tests (Jest + Testing Library) plus Maestro flows in `.maestro/` for a real phone. |

# Update 5 (Dec 2026)

| Request | What was done |
|---|---|
| Settings lost on reinstall | Settings now live in the hidden `_App` sheet of your Google file and are restored when you sign in again: theme, number format, currency, mode, fiscal year, default account / payment, hidden-from-safe accounts, category icons and colours, notification rules, first-run setup done. Changes save automatically a moment after you make them. App lock / hide-in-recents stay per phone on purpose. Bank links and goal / bill plans were already stored there. |
| Confirm on any day + real amount | A due payment stays until you confirm, on any day. For income (salary, interest) and for bills marked "amount is different each time", Confirm asks **how much you really got** and **the date**. Fixed payments stay one tap. "Mark fixed ones done" only covers fixed amounts. |
| FDR / DPS interest | Linked investments can **ask at maturity** (default for new links): it shows as due, you type what the bank paid (tax / fees change it), principal and interest are recorded, then it closes or renews. Off = an estimate is added automatically as before. Confirmation OFF everywhere means no alert and no waiting. |
| Reports | Day, week, month, quarter, year, fiscal year, 30 / 90 days, **all time** and **custom range**. Compares with the previous period, plain-language highlights, bars by day / week / month / year, balance line, categories with change, income sources, accounts, biggest expenses, habits. **PDF export with charts**, print, and CSV. |

# Update 4 (Dec 2026)

| Issue / request | What was done |
|---|---|
| Payout text ran outside the card | The label now wraps and the amount stays inside the card. |
| Auto FDR created entries back to 2020 | Nothing is recorded for dates before you link a bank. An auto-renewing FDR is only moved forward to its current cycle; real payouts start from the link day. |
| Hard to find / fix auto entries | Every automatic entry now carries its source (FDR, DPS, goal or bill). **Automatic transactions** button on each source, and a page (More > Automatic transactions) with everything grouped: edit, delete one, or delete all. Deleted entries are remembered and never come back. Earlier wrong entries show under "source no longer linked" so you can clear them. Rows are tagged Auto in Activity. |
| Goals had no payments | Goal: save a fixed amount monthly, or reach the target by a date (amount worked out). Pay from one account into a savings account. |
| Recurring bills / subscriptions | **Track payments** per item (also income such as salary). |
| Confirm or automatic | **Ask me before recording**: on = shows as Due (Home card, Due payments page, notification, morning reminder) with Paid / Skip until confirmed, every missed month listed. Off = recorded automatically, no alert. Paid creates the transaction (and raises the goal's Saved). |
| Goal completed | Congratulations card and notification. |

# Update 3 (Dec 2026)

| Request | What was done |
|---|---|
| Recurring FDR | Each FDR/other investment can **renew at maturity**: renew the principal (interest goes to your bank) or renew with the interest added. |
| Close an FDR | **Close and receive in bank** on the investment: type what the bank really paid (tax differs), it goes into the bank account and the investment is removed. |
| Bank tracking | Investments can be linked to a bank account. FDR: the amount leaves the bank on the start date. **DPS: one instalment per month leaves the bank automatically.** Matured investments pay principal + interest after tax into the bank by themselves. |
| Notification + Home alert | A phone notification when a payout is added, and an **Investment payouts** card on Home: what comes this month (with total), and what was already added (tap to correct to the real amount). |
| Home layout | **Bank & Cash** is the main card (tap = Accounts & wallets). Net worth, Invested and Loans have their own column. |
| Readable code | The whole codebase is formatted with Prettier (one statement per line). `docs/CODE_GUIDE.md` explains the folders. |

# Update 2 (Dec 2026)

| # | Issue / request | Fix |
|---|---|---|
| 1 | Google sign-in ended on "Unmatched Route" | The redirect link `com.googleusercontent.apps...:/oauthredirect` is now caught by `app/+native-intent.tsx`, shown as a short "Finishing sign-in" screen (`app/oauthredirect.tsx`) and returns to the app. A friendly `+not-found` screen replaces the developer error page. The router no longer navigates away mid sign-in. |
| 2 | Keyboard covered inputs at the bottom | New `src/lib/keyboard.tsx`: measures how far the keyboard covers the screen and pads exactly that much (works with Android 15+ edge-to-edge, where the OS no longer resizes the window), and scrolls the focused field into view. Used by every page, pop-up sheet, sign-in, setup and search. |
| 3 | Bottom menu overlapped phone navigation buttons | Tab bar height now adds the phone's safe-area inset (3-button bar or gesture pill), the add button floats above it, tabs and add button hide while typing. Page content keeps room for the nav bar. |
| 4 | Calculations in amounts | Type `100+120` and 220 is stored. Supports + - × ÷ ( ) and %. Shows live "= 220", tidies on leaving the field, and has + − × ÷ buttons. Also fixed: negative amounts (investment cash-in) could not be typed before. |
| 5 | Several people / Sheets | Profiles: one profile = one Sheet in the same Google account. Home avatar switches instantly; **Profiles & Sheets** page adds (new Sheet, existing Drive Sheet, or link), renames and removes. Offline copy, queued changes and per-Sheet options are kept separate per profile, so nothing mixes. |
| 6 | Store readiness | Real website/privacy/terms/delete-data URLs, developer credit in About, Delete-data links, Android backup disabled, iOS privacy manifest. |

# What changed in this release (your 14 requests, mapped)

| # | Request | What was done |
|---|---|---|
| 1 | Reuse existing Sheet after logout | New sign-in flow: **Continue with Google** remembers the last Sheet per account, otherwise searches your Drive for matching Sheets (tagged on creation), asks you to choose if several, and only offers "Create my Sheet" when none exists. Session expiry keeps your Sheet and shows a **Welcome back** screen. Sign out keeps the pointer; "Switch to a different Sheet" forgets it. |
| 2 | Better colours | Midnight black (backgrounds) 60%, electric blue (actions) 30%, sunset orange (accents: add button, alerts, highlights) 10%. Six accent colours selectable. |
| 3 | Same dark mode everywhere + setting | Every screen, including sign-in, uses the theme. Settings: Dark (default), Light, Auto, Black. Text size and compact spacing. |
| 4 | Global search | Search icon on every page header plus a search bar in More. Finds features, accounts, categories, transactions, bills, goals, loans and investments. Typing "salary" or "bank charge" opens the right page. |
| 5 | Values entered but not shown (salary) | New **Income & salary** page, **Next payday** card on Home, **Money calendar**, **Net worth**, and a **monthly money plan** on Plan (income minus bills, EMIs and savings = free to spend). |
| 6 | More relatable categories | Added Kids & School, Pets, Home & Maintenance, Fuel & Vehicle, Pocket Money, Pension, Rental Income, Bank Charges & Fees, Commute. Every category has an icon and colour you can change; Budgets are grouped (Essentials, Lifestyle, Family & giving, Money & debt). Template v1.2 has room for 60 categories. |
| 7 | Missing pages | Income, Calendar, Net worth, Alerts, Calculators, Money basics, Help & FAQ, About, Privacy & terms, Sync status, Setup wizard, Search. |
| 8 | Easier menu | Five tabs (Home, Activity, Plan, Reports, More). More groups every feature by purpose. Three modes: Simple (big buttons, basics only), Standard, Advanced. |
| 9 | Notifications and custom alerts | Alerts & reminders: build rules (balance below/above per account, budget percent, spending limit, large expense, savings rate, forgot to log, goal milestone, bills/EMIs/maturities, daily and weekly reminders). Evaluated when data syncs and about hourly in the background where Android allows; date-based reminders are scheduled on the phone. |
| 10 | More features | Setup wizard, calendar, net worth, calculators, conflict review, rename-everywhere, delete protection, privacy screen, haptics, decimals option. |
| 11 | About section | About page with version, features, links, legal. |
| 12 | Website | `website/`: Home, Features, How it works, Security, FAQ, Support, About, Privacy policy, Terms, Delete your data. Same logo and theme, dark/light toggle, SEO files, ready for Google OAuth verification. |
| 13 | Logo | One logo, generated into app icon, adaptive and monochrome icons, splash, notification icon, Play icon, feature graphic, website SVGs and favicons. |
| 14 | Icons not emoji | All emoji and symbol glyphs replaced with a consistent icon set: category, account, payment method, transaction type and feature icons. |

## Extra problems found and fixed
- Queued offline changes disappeared from the screen after restarting offline. They are now shown on top of the saved snapshot.
- Conflicts were detected but had no way to resolve them. New **Sync status** screen: Keep mine / Keep Sheet's.
- Renaming an account, category or payment method orphaned old entries. You are now offered to update everywhere; deleting warns how many entries use it.
- Expired Google sessions showed raw errors. Now a friendly screen; all API errors are translated into plain language.
- A crash in one screen could blank the app. Added a recovery screen.
- Hard-coded colours and a white sign-in screen. Everything is theme-driven.
- "Preview hidden in recent apps" was overstated. It is now an explicit Privacy screen setting.
- Today's date used UTC (wrong in the evening in Dhaka). Now local date.
- Category capacity raised from 35 to 60 with automatic handling of older Sheets (template v1.1 still works).
- Added account deletion path ("Delete data on this phone and sign out") required for store policies.

## Still not built (honest list)
CSV import, swipe gestures and bulk edit, automatic posting of recurring items, PDF export, Bangla text translation (digits only), Google Picker (narrow-scope) mode, in-app Sheet repair/upgrade, encrypted offline cache, money lent/borrowed (IOU) tracker. See `docs/DEVELOPER_GUIDE.md` roadmap.
