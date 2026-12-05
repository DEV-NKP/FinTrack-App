# FinTrack
Expo + TypeScript Android/iOS app whose **only storage is your own Google Sheet**. No server, no database, no ads.
Generate Preview APK:
npx expo install --check
npx expo-doctor
eas build -p android --profile preview --clear-cache


Read in this order:
1. `docs/SETUP_AND_LAUNCH.md` - what you must do (Google Cloud, build, first run)
2. `docs/QA_CHECKLIST.md` - test on a real phone
3. `docs/GOOGLE_VERIFICATION.md` and `docs/PLAY_STORE.md` - public launch
4. `docs/WHATS_NEW.md` - what changed in this release
5. `docs/DEVELOPER_GUIDE.md` - architecture, status, roadmap, AI prompts

Also: `docs/SHEET_SCHEMA.md` (Sheet contract), `docs/DESIGN.md`, `docs/SPEC.md`, `docs/samples/` (sample-data workbook), `store/` (Play graphics), `assets/brand/` (logo SVGs), `docs/tools/make_assets.py` (regenerates every icon). The marketing website is a separate folder: `fintrack-website.zip`.