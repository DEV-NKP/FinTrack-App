# Getting FinTrack's Google sign-in verified

Until verification is done, Google shows "Google hasn't verified this app" and caps the app at 100 test users. Verification removes that warning and the cap. Review times vary (days to several weeks), so start early.
Everything below is my best understanding of Google's current process. Google's Cloud Console wording changes, so follow its on-screen checklist and treat this as your preparation list.

## What you need before you apply
1. **A domain you own** (for example fintrack-app.com). Free subdomains (github.io, netlify.app, pages.dev) are usually not accepted as the app's domain.
2. **The website live on that domain** (folder `website/`, see `website/README.md`):
   - Homepage: `https://getfintrack.pages.dev/` explains what the app does.
   - Privacy policy: `https://getfintrack.pages.dev/privacy` (linked from the homepage footer, includes the Limited Use statement).
   - Terms: `https://getfintrack.pages.dev/terms`.
3. **Domain ownership verified** in Google Search Console (add the domain as a property and verify by DNS record). Use the same Google account that owns the Cloud project.
4. **Google Cloud project set up**: Sheets API and Drive API enabled, OAuth consent screen filled in.
5. **Logo**: upload `store/play-icon-512.png` (resize to 120x120 if asked). It is the same logo as the app.

## OAuth consent screen (Google Auth Platform)
- **App name:** FinTrack
- **User support email / developer contact:** your real email (same one on the website).
- **App logo:** the FinTrack icon.
- **App home page:** `https://getfintrack.pages.dev/`
- **Privacy policy link:** `https://getfintrack.pages.dev/privacy`
- **Terms of service link:** `https://getfintrack.pages.dev/terms`
- **Authorized domains:** `getfintrack.pages.dev` (note: pages.dev is a shared domain - Google may ask you to verify ownership in Search Console, or you may need a custom domain).
- **Publishing status:** move from Testing to **In production**, then submit for verification.

## Scopes to declare (Data Access)
| Scope | Category (check in Console) | Why |
|---|---|---|
| `.../auth/spreadsheets` | Sensitive | Read and write the user's own FinTrack tracker Sheet (transactions, budgets, settings). |
| `.../auth/drive.file` | Non-sensitive | Create the tracker Sheet and find the Sheet the app created, only files made or opened with FinTrack. |
| `openid`, `email`, `profile` | Basic | Show which account is connected and remember its Sheet on the device. |

Tip: the narrowest scopes give the smoothest review. If you later implement the Google Picker (roadmap item 8) you could drop `spreadsheets` and rely on `drive.file` alone, which can avoid sensitive-scope review. Until then keep `spreadsheets` and complete the sensitive-scope verification.

## Text to paste into the verification form
**How will you use each scope? (Sheets)**
> FinTrack is a personal finance app whose only storage is a Google Sheet in the user's own Drive. We use the Google Sheets scope to read the user's tracker spreadsheet (transactions, accounts, budgets, goals, loans, investments, settings) and to write new entries and edits the user makes in the app. Data goes directly between the user's device and Google; we operate no servers and never receive the data.

**(Drive file)**
> We use drive.file only to create the tracker spreadsheet from our template in the user's Drive and to find that same spreadsheet when the user signs in again, so we reconnect to it instead of creating a duplicate. We do not access any other Drive files.

**Why are narrower scopes not sufficient?**
> The app must read and edit a spreadsheet the user may have created or copied outside the app, and edit its cells. drive.file alone cannot open such a spreadsheet by link without a file picker.

**Does the app transfer Google user data to servers or third parties?**
> No. All processing happens on the user's device. A temporary copy may be kept in the app's private storage for offline use and is removed by the in-app "Delete data on this phone" option.

## Demo video (required for sensitive scopes)
Record a screen capture (unlisted YouTube video, English narration or captions, 2 to 4 minutes):
1. Show the Google Cloud consent screen settings: app name, logo, and the client ID.
2. Open the app, tap **Continue with Google**, and show the consent screen **with the URL/client ID visible** and the requested permissions.
3. Show the app creating or finding the Sheet, then open the Sheet in a browser to show the data.
4. Add a transaction in the app, then show it appearing in the Sheet.
5. Edit the Sheet and show the app updating.
6. Show **Settings > Delete data on this phone and sign out** and how to revoke access at myaccount.google.com/permissions.
7. Show the website homepage and the privacy policy page.

## Common rejection reasons (check before you submit)
- Homepage or privacy policy not on the verified domain, or not reachable without login.
- Privacy policy missing the Limited Use sentence or not describing how each scope is used.
- App name or logo on the consent screen not matching the website and app.
- Demo video does not show the OAuth consent screen with the client ID, or does not show all scopes in use.
- Requesting scopes that the app does not actually use.
- Placeholders such as "[Publisher name]" left on the website. Run `python tools/set_site.py` first.
