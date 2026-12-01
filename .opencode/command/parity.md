---
description: Re-check app maths against the Sheet template formulas
---
Open assets/template/Finance_Tracker_Template.xlsx logic (formulas in docs/SHEET_SCHEMA.md) and compare with src/domain. For any calculation that exists in both, make sure a parity test covers it; add missing tests and fix drift in src/domain (never in the Sheet contract unless the template version is bumped).
