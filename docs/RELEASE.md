# Release guide: production builds for Google Play and the App Store

Run every command from the project root. Do these in order.

## 0. Before you build
1. `npm install && npm test && npm run typecheck && npm run bundle-check` all pass.
2. `app.json`: set `version` (user-visible, e.g. `1.0.0`). Build numbers (`versionCode` / `buildNumber`) are automatic: `eas.json` uses `appVersionSource: remote` and the `production` profile has `autoIncrement`.
3. `eas.json` `base.env` contains the client ID(s), website URL and support email (EAS does not read `.env`).
4. `eas login`, then `eas whoami` shows your account. The project is linked through `extra.eas.projectId` in `app.json`.

## 1. Which build is which
| Profile | Output | Use it for |
|---|---|---|
| `development` | APK | Day-to-day testing with a dev client |
| `preview` / `production-apk` | APK (signed with your EAS keystore) | Installing directly on phones, sharing with testers outside Play |
| `production` | **AAB** (Android App Bundle) | **The file you upload to Google Play** |
| `production` (iOS) | IPA | **The file you submit to the App Store** |

Google Play does not accept APKs for new apps. Use `production` for the store and `production-apk` only for sideloading.

## 2. Android: signing keys and Google sign-in (the part people miss)
Google sign-in only works when the OAuth **Android client** was registered with the SHA-1 of the key that signed the installed app. You will have up to three keys:

| Key | Signs | Where to find the SHA-1 |
|---|---|---|
| Debug key | local `expo run:android` builds | `cd android && ./gradlew signingReport` |
| EAS keystore | `development`, `preview`, `production-apk`, and the upload key of your AAB | `eas credentials -p android` |
| **Play App Signing key** | **what users download from Google Play** | Play Console > your app > Test and release > **App integrity** > App signing |

One Android OAuth client holds one SHA-1, so create **one Android client per key** (Google Cloud > Google Auth Platform > Clients > Create client > Android, package `com.niloypaul.fintrack`, tick **Enable custom URI scheme** under Advanced settings). Then give each build the matching client ID. In `eas.json` override it per profile, for example:

```json
"production": {
  "extends": "base",
  "autoIncrement": true,
  "android": { "buildType": "app-bundle" },
  "env": { "EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID": "<client id created with the PLAY APP SIGNING SHA-1>" }
}
```

Leave the existing ID in `base` for the EAS-keystore builds. If a store build shows "Error 400: invalid_request / Access blocked" or "app not registered", the client ID and signing SHA-1 do not match.

## 3. Build and submit Android
```bash
eas build -p android --profile production        # creates the .aab
```
First time only: create the app in Play Console, upload the first `.aab` manually (Internal testing), and enrol in Play App Signing. Then copy the **Play App Signing SHA-1** into a new Android OAuth client (step 2), put that client ID in the `production` profile, and rebuild. After that you can submit from the CLI:
```bash
eas submit -p android --profile production       # needs a Google Play service-account JSON (keep it OUT of git)
```
Complete the store listing, Data safety, content rating and app-access (test account) forms using `docs/PLAY_STORE.md`. Personal developer accounts created recently must run a closed test (about 12 testers for 14 days) before production access; check the console for the current rule.

Quick sideload build for testers: `eas build -p android --profile production-apk`.

## 4. iOS (App Store)
1. Apple Developer Program membership.
2. Google Cloud: create an **iOS** OAuth client with bundle ID `com.niloypaul.fintrack`. Put its ID in `eas.json` as `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (the reversed ID URL scheme is added automatically by `app.config.js`).
3. `eas build -p ios --profile production` (EAS manages certificates and provisioning; sign in to your Apple account when asked).
4. `eas submit -p ios --profile production`, then finish the listing in App Store Connect: screenshots, description, privacy policy URL, **App Privacy** answers (FinTrack collects no data), support URL and age rating.
5. Review notes: explain that sign-in with Google is only used to read and write the user's own Google Sheet, and provide a test Google account with a sample Sheet. `app.json` already declares no non-exempt encryption and includes the iOS privacy manifest.

## 5. Public URLs to enter everywhere
- Website: https://getfintrack.pages.dev/
- Privacy policy: https://getfintrack.pages.dev/privacy
- Terms: https://getfintrack.pages.dev/terms
- Data deletion: https://getfintrack.pages.dev/delete-data
- Developer: Niloy Kanti Paul, https://dev-nkp.github.io/

## 6. After release
Bump `version` for each release, rebuild with `production`, and add release notes. Keep `docs/WHATS_NEW.md` current.
