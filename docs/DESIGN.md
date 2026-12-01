# Design system - "calm, confident money"
Reference: Material 3 structure (layout, states, accessibility) + Revolut/Monzo finish (large numerals, rounded cards, bold category colour, delightful micro-interactions). Tokens: `src/theme/tokens.ts`.

- **Home:** greeting + privacy eye toggle, hero balance (display type) with sparkline, "Safe to spend today" ring, alert chips (budget/EMI/maturity/fee), account carousel, quick actions (Add, Transfer, Scan SMS), recent activity.
- **Add transaction:** bottom sheet, big amount pad first, type segmented control (Income/Expense/Transfer/Investment), account + category chips (recent first), live "auto-category" suggestion from the note, repeat-last / template chips (e.g. "Metro Rail pass"), save with haptic + undo snackbar.
- **Lists:** grouped by day with daily total, swipe left delete (with undo) / right edit, long-press multi-select, sticky search + filter chips.
- **Charts:** minimal axes, gradient areas, tap-to-scrub tooltips, animated transitions, colour-blind-safe palette, each chart has a text summary for screen readers.
- **Motion:** 120/220/360 ms, spring for sheets, number count-up, skeleton loaders (never blank spinners). Respect reduce-motion.
- **Customisation:** theme (system/light/dark/AMOLED), 7 accent colours, density (comfortable/compact), card style, home widget order/visibility, per-category icon+colour, number format, first day of week, fiscal year start (BD: July).
- **Accessibility:** dynamic type, contrast AA, labels/roles, 44pt targets, haptics optional.
