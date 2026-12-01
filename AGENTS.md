# FinTrack - agent rules (read before every task)
Expo SDK 58 / React Native / TypeScript (strict) / expo-router. Only storage: the user's Google Sheet. Full context: docs/DEVELOPER_GUIDE.md.

## Non-negotiable
1. No backend, database, analytics or third-party servers. Data flows phone <-> Google only.
2. Sheet contract = `src/schema/sheetSchema.ts` + `docs/SHEET_SCHEMA.md`. Write ONLY `TABLES.*.writeSegments` and `CELLS`. Never write formula columns, insert/delete rows/columns, or rename tabs/headers. "Delete" = clear values. Layout change = bump template version everywhere + migration.
3. Calculations that exist in the Sheet must match it: `npm run parity` stays green; add fixtures/tests for new ones.
4. Security: tokens only in expo-secure-store; never log tokens, amounts, notes or the spreadsheet id.
5. Transactions go through the offline queue (idempotent by Entry ID). Conflicts are surfaced, never silently overwritten.
6. Done = `npm test` + `npm run typecheck` + `npm run bundle-check` all pass. No `any`, no `@ts-ignore`.
7. UI: tokens from `src/theme`, components from `src/ui`; every screen has loading/empty/error states, dark mode, accessibility labels, 44pt targets. Money via `src/lib/format.ts` only (BDT, lakh/crore, hide-amounts).
8. Small conventional commits. Update docs/DEVELOPER_GUIDE.md status table when features change.
