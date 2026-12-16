# Publishing FinTrack on Google Play

Everything here is ready to copy. Items marked (you) need your own accounts or decisions. Google changes Play Console rules often, so treat the console's own checklist as the final authority.

## 1. One-time (you)
- Create a **Google Play Developer account** (one-time fee, identity verification required).
- **New personal accounts** are, as far as I know, required to run a **closed test with about 12 testers for 14 days** before applying for production. Start the closed test as early as possible.
- Complete **Google verification** of sign-in first (docs/GOOGLE_VERIFICATION.md) so testers do not see the "unverified app" warning.

## 2. Build the release
1. In `eas.json` put your real Android client ID, website URL and support email in the `base` env block.
2. In Google Cloud, create an Android OAuth client for the **production** signing key (run `eas credentials`, Android, production, copy the SHA-1). If you use Play App Signing also add the **Play signing key SHA-1** (Play Console > Release > Setup > App signing).
3. `eas build -p android --profile production` creates an `.aab`. Upload it in Play Console (Internal testing first).
4. Bump versions for each release: `version` in `app.json`; `versionCode` is automatic with `autoIncrement`.

## 3. Store listing text
**App name (30 characters max):** FinTrack: Money in Your Sheet
**Short description (80 max):** Private money tracker that keeps everything in your own Google Sheet.
**Full description (4,000 max):**
```
FinTrack is a simple, private and powerful money tracker for everyone, from first-time savers to experts. Everything you record is saved in a Google Sheet in your own Google Drive. There are no ads, no tracking and no FinTrack servers, so your financial data stays yours.

WHY PEOPLE LOVE FINTRACK
- Your data, your Sheet: open and edit it in Google Sheets any time. No lock-in.
- Works offline: add entries without internet; they sync automatically later.
- Easy for every age: Simple mode with big buttons, adjustable text size, dark and light themes.
- Private by design: sign in with Google, optional fingerprint or face lock, hide amounts with one tap.

TRACK
- Income, expenses, transfers and investments, with as many entries per day as you like.
- Quick entry: type "bkash 450 pathao" or paste a payment message and FinTrack fills in the entry.
- Automatic categories, search, filters, undo, duplicate and edit.
- Cash, bank, bKash, Nagad and Rocket accounts, with reconciliation.

PLAN
- Monthly budgets with early warnings.
- Salary and income overview: expected versus received, and your next payday.
- Bills and subscriptions, plus a planner for yearly and quarterly costs such as bank charges and insurance.
- Money calendar for pay days, bills, EMIs and maturities.
- Savings goals and an emergency fund.

GROW
- DPS, FDR and Sanchayapatra with maturity dates and expected returns.
- Loans and EMI with outstanding balance and next due date.
- Net worth: everything you own minus everything you owe.
- Calculators for EMI, deposits, DPS, goals and growth.

UNDERSTAND
- Reports by month, quarter, year or fiscal year, with category trends and spending heatmap.
- Safe-to-spend today and a 30, 60 or 90 day cash forecast.
- Financial health score, unusual-spending detection and CSV export.

STAY INFORMED
- Build your own alerts: balance below or above an amount, budget reaching a percentage, bills and EMIs due soon, goals, daily reminders and weekly summaries. Rules run on your phone.

MADE FOR BANGLADESH AND THE WORLD
- Taka with lakh and crore grouping, Bangla digits, July to June fiscal year, or change the currency and format to your own.

PRIVACY
FinTrack asks for Google permission only to read and edit the tracker Sheet it uses and to create it in your Drive. We never receive your data. Delete everything from your phone any time in Settings.

FinTrack is not financial advice. Interest and tax figures are estimates.
```
**Category:** Finance · **Tags:** personal finance, budget, expense tracker, savings.
**Contact email:** your support email · **Website:** https://getfintrack.pages.dev/ · **Privacy policy URL:** `https://getfintrack.pages.dev/privacy`

## 4. Graphics (included in `store/`)
- App icon 512x512: `store/play-icon-512.png`
- Feature graphic 1024x500: `store/play-feature-graphic-1024x500.png`
- **Phone screenshots (you):** at least 2, ideally 6 to 8, taken on a real phone (9:16). Suggested: Home, Add transaction, Budgets, Money calendar, Income, Alerts builder, Reports, Simple mode. Use the **sample data workbook** (`docs/samples`) in a test Sheet so amounts look realistic, and turn on "Hide amounts" off for screenshots. Do not show a real email or real balances.

## 5. App content declarations (Play Console > Policy)
- **Privacy policy:** URL above.
- **App access:** "All or some functionality is restricted": provide a Google test account email and password for reviewers (create a fresh Google account with a sample Sheet), and say "Tap Continue with Google, choose this account".
- **Ads:** No.
- **Target audience:** I suggest "18 and over" or "13 and over", not children. Signing in needs a Google account and the app is not child-directed, which avoids the Families program obligations. Mention in the description that children should use it with a parent. Choose what matches your intent.
- **Content rating:** answer the questionnaire honestly: no violence, no user-generated public content. Expect a low rating.
- **News app / COVID / government:** No.
- **Financial features declaration:** declare **Personal finance management** (tracking). The app does not provide loans, trading, banking or payments.
- **Data safety** (my conservative guidance; check against what the form asks): 
  - Data collected by the developer: **None** (no developer servers).
  - If the form's definition counts data the app sends to Google on the user's behalf, declare: *Personal info: Email address* and *Financial info: User-entered financial data*, purposes **App functionality**, **not shared** with third parties, **encrypted in transit**, and "users can request data deletion" with the URL `https://getfintrack.pages.dev/delete-data.html`.
- **Permissions:** the app requests only notifications, biometrics and internet. If asked why Boot Completed is requested: it lets scheduled reminders keep working after the phone restarts.

## 6. Release checklist
- [ ] Device QA passed (docs/QA_CHECKLIST.md) on at least two phones, including an older Android version.
- [ ] Website live on your domain, placeholders replaced, privacy policy reachable.
- [ ] OAuth verified (or testers added as test users).
- [ ] Production Android OAuth client SHA-1 added (upload key and Play signing key).
- [ ] Closed test run for the required period with feedback fixed.
- [ ] Listing text, graphics, screenshots, declarations complete.
- [ ] Release notes: "First release: track spending, budgets, bills, goals, alerts and reports, stored in your own Google Sheet."
- [ ] Roll out to production, start at 20% then increase if no crashes.

## 7. After launch
Reply to reviews, watch Play Console's Android vitals (crashes/ANRs), and keep `docs/DEVELOPER_GUIDE.md` roadmap in mind for updates. Each new release: bump `version`, run `npm test && npm run typecheck && npm run bundle-check`, `eas build -p android --profile production`, upload to Play.


## Public URLs to enter in the consoles
- Website: https://getfintrack.pages.dev/
- Privacy policy: https://getfintrack.pages.dev/privacy
- Terms: https://getfintrack.pages.dev/terms
- **Data deletion (Play Console > App content > Data safety > account/data deletion):** https://getfintrack.pages.dev/delete-data
- Developer: Niloy Kanti Paul (https://dev-nkp.github.io/)
- In-app: About, Legal and Settings screens link to all of these; Settings > Delete data on this phone and sign out wipes local data and revokes Google access.

## Voice entry and the microphone permission
The microphone is used only when the person taps Speak on Quick entry. Speech is turned into text by the phone's own speech service
(Google on Android, Apple on iOS); FinTrack does not record, store or upload audio. Declare microphone access with that purpose in
the Data safety form and the iOS privacy details.
