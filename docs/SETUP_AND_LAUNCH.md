# FinTrack - Setup & Launch Guide (things YOU must do)

I (Claude) built and tested everything that can be tested without a phone or your Google account. The steps below are the parts only you can do.
Total time: about 45-60 minutes the first time.

## What you need
- A computer with **Node.js 20+** (nodejs.org) and **Git** (optional).
- Your **Google account** (the Drive that will hold the Sheet).
- An **Android phone** (easiest). iPhone works too but needs a paid Apple Developer account ($99/yr) to install on a real device.
- A free **Expo account** (expo.dev) for cloud builds (no Android Studio needed).

## Step 1 - Unpack and install
```
unzip fintrack-app.zip
cd fintrack-app
npm install
npm test            # should print: PARITY OK, PARSER TESTS OK, SLOT TABLE TESTS OK
npm run typecheck   # should print nothing (no errors)
```

## Step 2 - Google Cloud (one time)
1. Go to https://console.cloud.google.com and create a **new project** (name: "FinTrack").
2. **APIs & Services -> Library**: enable **Google Sheets API** and **Google Drive API**.
3. **Google Auth Platform** (OAuth consent screen):
   - User type **External**, app name FinTrack, your email as support + developer contact.
   - **Audience**: add your own Gmail as a **test user**.
   - **Data Access**: add the scopes `.../auth/spreadsheets` and `.../auth/drive.file`.
   - **Publishing status**: as far as I know, apps left in *Testing* get login tokens that **expire after 7 days**, forcing re-login. For personal use click **Publish app** (In production). Google will show an "unverified app" warning when you sign in - tap *Advanced -> Go to FinTrack*. Verification is only needed if you distribute to many people. Please double-check this in Google's current docs.
4. **Clients -> Create client -> Android**: package name `com.yourname.fintrack` (change it in `app.json` first if you want your own), plus the **SHA-1 fingerprint** (Step 3 below shows how to get it).
5. (iPhone only) **Create client -> iOS** with your bundle id.
6. Copy `.env.example` to `.env` and paste the client IDs:
```
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=1234-abc.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
EXPO_PUBLIC_ACCESS_MODE=full
```
Leave `ACCESS_MODE=full` - it lets you paste any Sheet URL. (`picker` mode is a stub, see Developer Guide.)

## Step 3 - Build the app (cloud build, no Android Studio)
```
npm install -g eas-cli
eas login
eas build:configure                 # accept defaults
eas credentials                     # Android -> development -> shows the SHA-1; paste it into the Google Android client (Step 2.4)
eas build -p android --profile development
```
When the build finishes you get a link/QR to download the **.apk** - install it on your phone (allow "install unknown apps").
Then on your computer: `npx expo start --dev-client` and open the app on your phone (same Wi-Fi). For a standalone app with no computer needed use `--profile preview`.

Local alternative (needs Android Studio): `npx expo prebuild` then `npx expo run:android`.

## Step 4 - First run
1. Open FinTrack -> **Create a new sheet from template** -> sign in with Google -> approve access.
2. A Sheet named "Finance Tracker Pro" appears in your Drive. The app opens on Home.
3. Open **More -> Sheet Doctor**: it should say *Matches*.
4. Go to **More -> Accounts** and set your real opening balances. Add your categories/budgets in **More -> Categories & budgets**.
5. Tap **+** to add your first transaction. Open the Sheet in Google Sheets and confirm the row appears.
6. Work through `docs/QA_CHECKLIST.md` once (30 minutes). **Tell me (or your AI tool) anything that fails.**

## If "Create from template" fails
The app uploads the bundled `.xlsx` and asks Google Drive to convert it. If conversion drops something (formulas, dropdowns, charts) or Drive rejects the upload:
1. Upload `assets/template/Finance_Tracker_Template.xlsx` to Google Drive yourself.
2. Open it -> **File -> Save as Google Sheets**.
3. In the app choose **Connect an existing sheet** and paste that Sheet's URL.
The app works identically either way.

## Already have the old tracker?
Your old monthly sheets are not auto-imported. Easiest: paste old rows into the **Transactions** sheet columns A-H (Date, Type, Account, To Account, Category, Amount, Payment Method, Note). Leave columns I-L alone; the app assigns Entry IDs on first load.

## Security checklist
- Settings -> **App lock** on; keep a screen lock on your phone.
- Never commit `.env` or keystores (already in `.gitignore`).
- Settings -> **Switch sheet / sign out** revokes the app's Google access. You can also revoke at myaccount.google.com -> Security -> Third-party access.
- The app stores an offline snapshot of your data in its private storage (not encrypted by the app). Use *Clear offline cache* if you sell/lose the phone, and rely on the phone's own encryption + lock.

## Sample data
`docs/samples/Finance_Tracker_SAMPLE_DATA.xlsx` is the same workbook filled with sample data (185 transactions) so you can see every chart and report before using your own data. Do not connect the app to it for real use.
