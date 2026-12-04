# FinTrack - Developer Guide (for you, any developer, or any AI coding tool)

## 1. What this is
Expo SDK 58 + React Native + TypeScript (strict) + expo-router. **No backend, no database**: all finance data lives in the user's Google Sheet; the app talks to Google's Sheets/Drive REST APIs directly. The Sheet layout is a contract (`docs/SHEET_SCHEMA.md`, `src/schema/sheetSchema.ts`) - the Sheet must stay fully usable without the app.

## 2. Status: what is built vs not
Verified without a device: type-check clean; Android JS bundle (`npm run bundle-check`); native Android project generation with all config plugins (`expo prebuild`); domain maths equal the real Sheet formulas (`npm run parity`: 185 transactions, investments, loans, goals, budgets, recurring); parsers; Sheet write layer against an in-memory fake sheet (formula columns never written, conflicts, capacity); offline-overlay, rename cascade, error mapping, version-aware capacity (`test:pending`); alert rules, calendar, income, calculators, search, icon validity (`test:domain`); Sheet Doctor anchors match the real template; website pages checked in a headless browser.
**NOT verified (needs a phone + your Google account):** OAuth sign-in, Drive upload and conversion of the template, real Sheets API calls, notifications and the background task on real Android, biometric lock, share sheet, visual polish on devices. Run `docs/QA_CHECKLIST.md`.

| Area | Built | Not built / limits |
|---|---|---|
| Connect | Continue with Google, reuse remembered or Drive-found Sheet, choose among several, create only if none, connect by link, session-expired screen, Sheet Doctor | Picker (drive.file-only) mode, in-app Sheet repair/upgrade |
| Transactions | add/edit/delete/duplicate/undo, search/filters, offline queue shown after restart, conflict review screen, quick entry, SMS paste parser, templates, rename cascade | swipe/bulk edit, CSV import, receipts, auto-post recurring |
| Plan | monthly money plan, budgets (grouped, icons), recurring, periodic costs planner, regular-cost quick log, investments, loans, goals, accounts + reconcile, categories with icons/colours, income and salary page, money calendar, net worth | amortisation screen UI (function exists), IOU tracker |
| Reports and insights | month/quarter/year/fiscal/90-day, charts, heatmap, CSV export; safe-to-spend, forecast, health score, anomalies, duplicates, what-if | PDF/PNG export, chart tooltips |
| Alerts | rule builder (13 trigger types), scheduled reminders, condition checks on sync + background task, test notification | exact timing of background checks depends on Android battery rules |
| Customisation | Simple/Standard/Advanced, dark/light/auto/black, 6 accents, text size, density, haptics, lakh-crore, decimals, Bangla digits, fiscal start, defaults, privacy screen, app lock | Bangla text translation, prefs not synced across devices |
| Help | search, About, Help/FAQ, Money basics, Privacy and terms, calculators, setup wizard | |
| Release | logo and all icons, splash, notification icon, EAS profiles, Play and Google verification guides, website | device QA, store screenshots (you) |

## 3. Commands
`npm test` (all logic tests: parity, parse, slots, pending, domain) - `npm run typecheck` - `npm run bundle-check` - `npx expo start --dev-client` - `eas build -p android --profile development`

## 4. Architecture map
```
app/                       expo-router screens: (tabs)/{index,transactions,plan,reports,more}, add (modal), entity/[kind], budgets, periodic, insights, income, calendar, networth, alerts, tools, learn, help, about, legal, sync, search, welcome, settings, doctor, connect
src/schema/sheetSchema.ts  THE sheet contract: tabs, table ranges, which columns are writable, anchor headers
src/services/google/       auth.ts (OAuth+SecureStore) - sheetsApi.ts (fetch+retry) - errors.ts (types) - driveTemplate.ts (create from template)
src/services/sheet/        slotTable.ts (generic fixed-capacity table CRUD) - codecs.ts (row<->entity) - repository.ts (loadAll, Sheet Doctor)
src/services/sync/         offlineQueue.ts (persisted write queue, idempotent via Entry ID)
src/domain/                pure logic mirroring Sheet formulas: aggregate, recurring, investments, loans, budget(+goals), insights, reports, parse; plus alerts, calendar, income, calc, search, pending, rename, categoryMeta
src/state/                 session (sheet pointer), prefs (UI prefs), alerts (rules), data (React Query + actions), buildDerived (pure) + derived (hook)
src/ui/                    primitives, Icon, Logo, fields, sheet, charts (react-native-svg), toast, SessionExpired, ErrorBoundary
src/features/              entities.ts (declarative config for 8 CRUD sections), common.tsx
__tests__/                 parity.ts, parse.ts, slotTable.ts (+ fixtures)
assets/template/           the clean Sheet template v1.2 (xlsx) that new users get
assets/brand/              logo SVGs (docs/tools/make_assets.py regenerates every icon and store graphic)
store/                     Play icon and feature graphic
docs/template_builder/     build.py that generates the template (CLEAN=1 for the clean one)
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
1. **Fix whatever fails in device QA.** Prompt: "Here are my QA failures: <paste>. Fix root causes, add tests."
2. **Swipe + bulk actions:** react-native-gesture-handler swipe (left delete with undo, right edit) and multi-select bulk delete / change category.
3. **Recurring auto-post inbox:** due items appear in a "Due today" list on Home with Confirm/Skip; Confirm creates the transaction. Never post silently.
4. **Statement CSV import:** column mapping, dedupe by date+amount+note, preview before writing.
5. **Google Picker mode** so `EXPO_PUBLIC_ACCESS_MODE=picker` works with only the drive.file scope (can remove the sensitive `spreadsheets` scope).
6. **Sheet Doctor repair + upgrade** via `spreadsheets:batchUpdate` (add `_App`, expand capacity, upgrade v1.1 to v1.2).
7. **IOU tracker** (money lent / borrowed): new template tab + codec + entity screen + alerts trigger (follow "Add a new section").
8. **Preferences and categories sync** through the `_App` sheet (`pref.*` rows).
9. **Loan detail screen** with `amortization()` and an extra-payment simulator.
10. **Exports:** PDF/PNG reports with masked amounts.
11. **Encrypt the offline cache** (key in SecureStore) or use expo-sqlite with encryption.
12. **Bangla UI text** (i18n), charts with tap tooltips, widgets.
13. **UI tests** (jest-expo + Testing Library) for add flow, connect flow and entity screens.

## 8. Troubleshooting
- *Sign-in loops / "redirect_uri_mismatch":* package name, SHA-1 and client ID must match; rebuild after changing `.env` (the scheme is baked in at build time).
- *"Access blocked: app not verified":* add yourself as test user or publish to production (see setup guide).
- *403 from Sheets/Drive:* APIs not enabled in the Cloud project, or scopes missing on the consent screen.
- *Sheet Doctor says header mismatch:* someone edited headers/tabs in the Sheet; restore them from `assets/template`.
- *Numbers differ from the Sheet:* run `npm run parity`; compare formulas in the Sheet to `src/domain`.
- *Token expires after 7 days:* consent screen still in Testing - publish it.
