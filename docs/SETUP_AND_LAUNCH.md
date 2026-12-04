# FinTrack - Setup & Launch Guide (things YOU must do)

Everything that can be built and tested without a phone or your accounts is done. This guide lists what only you can do. Allow about 1 hour for first install, then the longer steps (Google verification, Play Store) run in the background.

## 0. What you need
Node.js 20+, Git, a Google account, an Android phone, a free Expo account (expo.dev). For the public launch also: a domain name and a Google Play Developer account.

## 1. Install and check
```
cd fintrack-app
npm install
npm test            # PARITY OK, PARSER TESTS OK, SLOT TABLE TESTS OK, PENDING/RENAME/ERROR TESTS OK, DOMAIN2 TESTS OK
npm run typecheck   # no output = no errors
```
Keep the project in a folder of its own and in its own git repository (`git init`), away from other projects. EAS uploads the whole git repository, and stray files from a parent repo can make the upload fail.

## 2. Google Cloud (one time)
1. console.cloud.google.com, create a project "FinTrack". **APIs & Services > Library:** enable **Google Sheets API** and **Google Drive API**.
2. **Google Auth Platform**: audience External, add your own Gmail as a test user, add scopes `spreadsheets` and `drive.file`. Publish to "In production" for personal use (otherwise, as far as I know, logins expire after 7 days). For a public launch follow `docs/GOOGLE_VERIFICATION.md`.
3. **Clients > Create client > Android.** Package name `com.niloypaul.fintrack` (or your own; it must equal `android.package` in `app.json`). SHA-1: run `eas credentials`, Android, choose the build profile, Keystore, and copy the SHA-1.
4. Open that Android client, **Advanced settings**, tick **Enable custom URI scheme**, Save. (Without this Google shows "Error 400: invalid_request / Access blocked". Wait a few minutes after saving.)
5. Copy the client ID.

## 3. Put the client ID where the build can see it
- **EAS cloud builds:** edit `eas.json`, the `base` block, and paste your client ID (and later your website URL and support email). `.env` is NOT uploaded to EAS, only `eas.json` is. The client ID is not a secret.
- **Running locally (`npx expo start`):** copy `.env.example` to a file named exactly `.env` and fill it in. `.env.example` itself is ignored.
- The ID is baked into the app at build time. After changing it you must **build again**.

## 4. Build the Android app
```
npm install -g eas-cli
eas login
eas build -p android --profile production-apk     # standalone APK you can install and share
```
`development` makes a dev-client APK that needs your computer; `preview` and `production-apk` are standalone APKs; `production` makes the `.aab` for Google Play. Builds on the free EAS plan wait in a queue. Windows alternative without the queue: Android Studio plus `npx expo prebuild --platform android` and `gradlew.bat assembleRelease` from a short folder path without spaces; add that build's SHA-1 to the Google client too.

## 5. First run (what you should see)
1. Open the app: dark FinTrack screen, **Continue with Google**.
2. Sign in. It looks for your existing Sheet first. If none is found it asks before creating one.
3. A short setup wizard: mode, balances, optional salary.
4. Home shows balances, **Next payday** (your salary), budgets and recent activity.
5. Sign out in Settings and sign in again: it must reconnect to the **same** Sheet, not make a new one.
6. Go through `docs/QA_CHECKLIST.md`.

## 6. Website, verification and Play Store
1. `website/README.md`: replace placeholders with your real details and publish the site on your domain.
2. `docs/GOOGLE_VERIFICATION.md`: verify the domain, submit the OAuth app for verification.
3. `docs/PLAY_STORE.md`: listing text, graphics (in `store/`), declarations, release checklist.

## 7. If something goes wrong
| Symptom | Fix |
|---|---|
| "Missing Google OAuth client id" | The ID was not in the build. Put it in `eas.json` base env, commit, rebuild. |
| "Access blocked: invalid_request" | Android client > Advanced settings > Enable custom URI scheme. Check package name and SHA-1. |
| "redirect_uri_mismatch" | Package name or SHA-1 differ from the client. |
| "Access blocked: app not verified" | Add your Gmail as a test user, or publish the app. |
| 403 "API has not been used" | Enable Sheets and Drive APIs in the same Cloud project. |
| EAS upload fails with filename-casing message | The git repository is wrong or contains extra folders. `git init` inside `fintrack-app` and commit. |
| Template creation fails | Upload `assets/template/Finance_Tracker_Template.xlsx` to Drive, File > Save as Google Sheets, then connect it with its link. |

## 8. Security checklist
Turn on App lock and Privacy screen in Settings, keep a screen lock on the phone, never commit `.env` or keystores, and use "Delete data on this phone and sign out" if you sell or lose the phone. The offline copy is not encrypted by the app; rely on phone encryption.

## 9. Sample data
`docs/samples/Finance_Tracker_SAMPLE_DATA.xlsx` is the template filled with 185 sample transactions: useful for screenshots and for a Google test account. Do not use it for real data.
