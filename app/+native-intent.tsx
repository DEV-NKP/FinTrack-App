/**
 * Android/iOS hand every deep link to Expo Router. Google's sign-in comes back as
 * `com.googleusercontent.apps.<id>:/oauthredirect?code=...`, which is NOT a screen, so the router used to show
 * "Unmatched Route". The sign-in library reads the code from the same link on its own; here we only make sure the router
 * lands on a real (invisible) screen that returns straight to where the user was.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/oauthredirect|oauth2redirect|[?&]code=.*[?&]scope=/i.test(path)) return '/oauthredirect';
  } catch {
    /* fall through */
  }
  return path;
}
