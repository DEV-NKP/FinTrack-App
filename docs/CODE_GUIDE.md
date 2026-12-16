# Code guide (where things live)

| Folder | What is in it | Rule of thumb |
|---|---|---|
| `app/` | One file per screen (expo-router). `(tabs)/` = the 5 bottom tabs. | Screens only lay things out; money logic lives in `src/domain`. |
| `src/domain/` | Pure calculations (budgets, loans, investments, bank links, alerts). No network, no storage. | Easy to test: every file here has a test in `__tests__/`. |
| `src/services/` | Talking to the outside: Google sign-in, Sheets, Drive, notifications, the offline queue. | Nothing in here draws UI. |
| `src/state/` | App state: session and profiles, preferences, loaded Sheet data, derived numbers. | `buildDerived.ts` turns raw Sheet data into everything screens show. |
| `src/features/` | Reusable pieces of screens that know about FinTrack (payouts card, investment form parts). | |
| `src/ui/` | Generic building blocks: buttons, cards, fields, sheets, toast. | No FinTrack-specific logic. |
| `src/lib/` | Small helpers: dates, money format, calculator (`expr.ts`), keyboard handling. | |

## Reading order for a new person
1. `src/schema/sheetSchema.ts` - what the Google Sheet looks like.
2. `src/state/data.tsx` and `src/state/buildDerived.ts` - how data is loaded and prepared.
3. `app/(tabs)/index.tsx` - the Home screen, as a typical example.

## Style
- Code is formatted by Prettier (`npm run format`; `npm run format:check` in CI). One statement per line, 110 columns.
- Comments explain WHY, not what. Every file starts with a short comment saying what it is for when that is not obvious.
- Before sending a change: `npm test`, `npm run typecheck`, `npm run bundle-check`.

## Investment bank links
`src/domain/investmentLinks.ts` plans what to do (record DPS instalments, pay matured FDR into the bank, renew or close).
`src/services/investmentAutomation.ts` carries the plan out; `src/hooks/useInvestmentAutomation.ts` runs it when data loads.
Every transaction it makes has a fixed id (`auto:...`), so running twice never records twice.
Links are stored in the hidden `_App` sheet (rows 6+) and on the phone (`src/services/sheet/linkStore.ts`).

## Goal and bill payments
`src/domain/schedules.ts` decides what is due, automatic or coming up (pure, tested). `src/domain/sources.ts` defines the
`auto:<kind>:<sourceId>:<date>` id that ties every automatic transaction to its source. `src/domain/suppress.ts` remembers deleted
entries. Plans are stored with `src/services/sheet/metaStore.ts`. Screens: `app/dues.tsx`, `app/auto-entries.tsx`.

## Forecast, recaps, tax and Zakat
`src/domain/nlEntry.ts` (sentences to transactions), `cashflow.ts` (forecast and investment ideas), `recap.ts`, `incomeTax.ts`, `zakat.ts`,
`statements.ts` (documents for PDF / Excel). `src/services/background*.ts` and `insightNotifications.ts` run in the background.
Tax rates live in `TAX_RULES` (one table per assessment year): update it after each budget.

## Tests
`npm test` runs the pure-logic tests (`__tests__/`, with `tsx`) and the screen tests (`__screens__/`, Jest). `.maestro/` has flows
for a real phone: `maestro test .maestro/quick-entry.yaml`.
