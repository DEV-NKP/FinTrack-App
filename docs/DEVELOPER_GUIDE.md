# FinTrack - Developer Guide (for you, any developer, or any AI coding tool)

## 1. What this is
Expo SDK 58 + React Native + TypeScript (strict) + expo-router. **No backend, no database**: all finance data lives in the user's Google Sheet; the app talks to Google's Sheets/Drive REST APIs directly. The Sheet layout is a contract (`docs/SHEET_SCHEMA.md`, `src/schema/sheetSchema.ts`) - the Sheet must stay fully usable without the app.

## 2. Status: what is built vs not
Verified here: type-check clean; Android JS bundle builds with Metro (`npm run bundle-check`); domain maths match the real Sheet formulas (`npm run parity`, 185 transactions + investments, loans, goals, budgets, recurring); parsers (`test:parse`); the Sheet write layer against an in-memory fake sheet incl. conflicts and "never write formula columns" (`test:slots`); Sheet Doctor anchors match the real template.
**NOT verified (needs a phone + your Google account):** OAuth login, Drive upload/conversion of the template, real Sheets API calls, biometric lock, share sheet, visual polish on devices. Run `docs/QA_CHECKLIST.md`.

| Area | Built | Not built / limits |
|---|---|---|
| Connect | Google sign-in (PKCE), create from template, connect by URL, Sheet Doctor check | `picker` (drive.file-only) mode is a stub; no automatic repair/migration of old sheets |
| Transactions | add/edit/delete/duplicate, undo, search, filters, offline queue, conflict errors, quick entry, SMS paste parser, quick templates | no swipe gestures / bulk select, no CSV import, no receipts, no auto-post of recurring (manual Log buttons) |
| Plan | budgets, recurring, **periodic costs planner (sinking fund)**, regular costs quick-log, investments, loans, goals, accounts + reconcile, categories/payments/keywords editors | offline queue covers transactions only (other tables need connection); no loan amortisation screen (function exists in `domain/loans.ts`) |
| Reports | month/quarter/year/fiscal/90-day, income vs expense, net savings, category donut + drill-down, category trends, heatmap, weekday, payment mix, repeat spends, balance trend, CSV export | no PDF/PNG export, no Sankey, charts have no tap-scrub tooltips |
| Insights | safe-to-spend, 30/60/90-day forecast, health score, anomalies, duplicates, what-if | what-if only for goals |
| Settings | theme/accent/density, lakh-crore, Bangla digits, hide amounts, fiscal start, defaults, Sheet rules, app lock, cache clear, sign out | no push notifications/reminders; Bangla is digits only (UI text English); preferences are on-device (not synced via `_App` sheet yet) |
| Quality | strict TS, accessibility labels/roles, dark mode | no app icon/splash assets (Expo defaults), no Jest/UI tests, no crash reporting (by design: no third parties) |

## 3. Commands
`npm test` (all logic tests) - `npm run typecheck` - `npm run bundle-check` - `npx expo start --dev-client` - `eas build -p android --profile development`

## 4. Architecture map
```
app/                       expo-router screens: (tabs)/{index,transactions,plan,reports,more}, add (modal), entity/[kind], budgets, periodic, insights, settings, doctor, connect
src/schema/sheetSchema.ts  THE sheet contract: tabs, table ranges, which columns are writable, anchor headers
src/services/google/       auth.ts (OAuth+SecureStore) - sheetsApi.ts (fetch+retry) - errors.ts (types) - driveTemplate.ts (create from template)
src/services/sheet/        slotTable.ts (generic fixed-capacity table CRUD) - codecs.ts (row<->entity) - repository.ts (loadAll, Sheet Doctor)
src/services/sync/         offlineQueue.ts (persisted write queue, idempotent via Entry ID)
src/domain/                pure logic mirroring Sheet formulas: aggregate, recurring, investments, loans, budget(+goals), insights, reports, parse
src/state/                 session (sheet id), prefs (UI prefs), data (React Query + actions), derived (everything screens need)
src/ui/                    primitives, fields, sheet (bottom sheet), charts (react-native-svg), toast
src/features/              entities.ts (declarative config for 8 CRUD sections), common.tsx
__tests__/                 parity.ts, parse.ts, slotTable.ts (+ fixtures)
assets/template/           the clean Sheet template (xlsx) that new users get
```
Data flow: screen -> `useDerived()` (cached `loadAll()`: ONE batch request for all tables) -> pure domain functions. Writes: transactions -> optimistic cache + `offlineQueue` -> `SlotTable` -> Sheets API; other tables -> `useTable()` -> `SlotTable` -> refresh.

## 5. Golden rules (also in AGENTS.md)
1. Only write the ranges in `TABLES.*.writeSegments`/`CELLS`. Never formulas, never insert/delete rows or columns, never rename tabs/headers. "Delete" = clear values.
2. Any calculation that also exists in the Sheet must have a parity test (`__tests__/parity.ts`).
3. No logging of tokens/amounts/notes. No third-party servers.
4. Layout change => bump `template_version` in the template builder, `CONFIG.template.version`, `sheetSchema.ts`, `SHEET_SCHEMA.md` together, and add a migration.

## 6. How-tos
**Add a field to a CRUD section** (e.g. "Notes" on Loans): add a column to the template (inputs only, at the END of the input block), extend the type in `types.ts`, the codec in `codecs.ts`, `readCols`/`writeSegments` in `sheetSchema.ts`, the `fields`/`rows` in `features/entities.ts`; bump the version; extend tests.
**Add a new section**: add a table to the template + schema + codec + `ENTITIES` entry + link from `plan.tsx`/`more.tsx`. The generic screen gives add/edit/delete for free.
**Add a report**: add a pure function to `domain/reports.ts` (+ test), render in `app/(tabs)/reports.tsx` with `src/ui/charts.tsx`.
**Expand capacity** (e.g. more than 5,000 transactions): in the template builder raise `N`, rebuild, update `TABLES` + named ranges; existing users: copy formulas I:K down in the Sheet and extend the named ranges (Data -> Named ranges). A proper in-app "expand capacity" tool is a good next feature (use `spreadsheets:batchUpdate`).
**Regenerate the template**: `python build.py` (the generator is in `docs/template_builder/build.py`; `CLEAN=1 OUT=path python build.py` for the clean one). Recalculate with LibreOffice to check for formula errors, then copy to `assets/template/`.
**Change the theme**: tokens in `src/theme/tokens.ts`, runtime in `useTheme.ts`.

## 7. Roadmap (priority order) + ready-to-paste AI prompts
Always start the prompt with: *"Read AGENTS.md and docs/DEVELOPER_GUIDE.md first. Follow the golden rules. Run `npm test`, `npm run typecheck` and `npm run bundle-check` before finishing."*
1. **Fix whatever fails in QA.** Prompt: "Here are my QA failures: <paste>. Fix root causes, add tests."
2. **Local notifications:** "Add expo-notifications reminders for recurring items due, investment maturities, budget exceeded and a weekly digest, scheduled from `useDerived()` data, with a Settings screen to choose which and when. No server."
3. **Swipe + bulk actions:** "Add react-native-gesture-handler swipe left=delete(with undo)/right=edit on transaction rows and a multi-select mode with bulk delete/change category."
4. **Recurring auto-post inbox:** "When a recurring item is due, show it in a 'Due today' inbox on Home with Confirm/Skip; Confirm creates a transaction. Never post silently."
5. **Loan screen:** "Add a loan detail screen using `amortization()` with schedule table and an extra-payment simulator."
6. **Statement CSV import:** "Import a bank/bKash CSV with column mapping, dedupe against existing transactions (date+amount+note), preview before writing."
7. **Preferences sync:** "Sync `usePrefs` (except secrets) to `_App` sheet rows `pref.*` (row 6+), last-write-wins."
8. **Picker mode (least privilege):** "Implement Google Picker in a WebView so `EXPO_PUBLIC_ACCESS_MODE=picker` can connect existing sheets with only the drive.file scope."
9. **Sheet Doctor repair + capacity expansion** via `spreadsheets:batchUpdate`.
10. **Exports:** PDF/PNG reports with masked amounts (expo-print / react-native-view-shot).
11. **Encrypt the offline cache** (key in SecureStore) or move to expo-sqlite with encryption.
12. **Bangla UI text** (i18n), charts with scrub tooltips (Skia), app icon/splash, store listing.
13. **Real UI tests** (jest-expo + Testing Library) for the add flow and entity screens.

## 8. Troubleshooting
- *Sign-in loops / "redirect_uri_mismatch":* package name, SHA-1 and client ID must match; rebuild after changing `.env` (the scheme is baked in at build time).
- *"Access blocked: app not verified":* add yourself as test user or publish to production (see setup guide).
- *403 from Sheets/Drive:* APIs not enabled in the Cloud project, or scopes missing on the consent screen.
- *Sheet Doctor says header mismatch:* someone edited headers/tabs in the Sheet; restore them from `assets/template`.
- *Numbers differ from the Sheet:* run `npm run parity`; compare formulas in the Sheet to `src/domain`.
- *Token expires after 7 days:* consent screen still in Testing - publish it.
