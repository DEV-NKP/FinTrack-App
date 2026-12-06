import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { CONFIG, SCOPES } from '@/config';

WebBrowser.maybeCompleteAuthSession();

/**
 * Google OAuth 2.0 (authorization-code + PKCE, "installed app" client types - no client secret).
 * Tokens live ONLY in the device secure store (Keychain / Keystore). No backend, no database.
 */
const DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};
const STORE_KEY = 'fintrack.tokens.v1';
const SECURE_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

import { AuthExpiredError } from './errors';
export { AuthExpiredError };

type Listener = () => void;
const expiredListeners = new Set<Listener>();
/** The UI subscribes so ANY expired session (foreground or background) shows the "sign in again" screen. */
export const onAuthExpired = (fn: Listener): (() => void) => {
  expiredListeners.add(fn);
  return () => {
    expiredListeners.delete(fn);
  };
};
const expired = (): AuthExpiredError => {
  expiredListeners.forEach((f) => f());
  return new AuthExpiredError();
};

interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  email?: string;
}

const clientId = (): string => {
  const id = Platform.OS === 'ios' ? CONFIG.google.iosClientId : CONFIG.google.androidClientId;
  if (!id) throw new Error('Missing Google OAuth client id. See .env.example and docs/SETUP_AND_LAUNCH.md.');
  return id;
};
/** Google native clients require the reversed client id as URL scheme. */
const redirectUri = (): string => {
  const reversed = 'com.googleusercontent.apps.' + clientId().replace('.apps.googleusercontent.com', '');
  return `${reversed}:/oauthredirect`;
};

const save = (t: StoredTokens) => SecureStore.setItemAsync(STORE_KEY, JSON.stringify(t), SECURE_OPTS);
const load = async (): Promise<StoredTokens | null> => {
  const raw = await SecureStore.getItemAsync(STORE_KEY, SECURE_OPTS);
  return raw ? (JSON.parse(raw) as StoredTokens) : null;
};

export async function signIn(): Promise<{ email?: string }> {
  const request = new AuthSession.AuthRequest({
    clientId: clientId(),
    scopes: SCOPES,
    redirectUri: redirectUri(),
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
    extraParams: { access_type: 'offline', prompt: 'consent' }, // 'offline' => refresh token
  });
  await request.makeAuthUrlAsync(DISCOVERY);
  const result = await request.promptAsync(DISCOVERY);
  if (result.type !== 'success')
    throw new Error(
      result.type === 'cancel' || result.type === 'dismiss' ? 'Sign-in cancelled' : 'Sign-in failed',
    );

  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId: clientId(),
      code: result.params.code ?? '',
      redirectUri: redirectUri(),
      extraParams: { code_verifier: request.codeVerifier ?? '' },
    },
    DISCOVERY,
  );
  const email = await fetchEmail(token.accessToken);
  await save({
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: Date.now() + (token.expiresIn ?? 3600) * 1000,
    email,
  });
  return { email };
}

async function fetchEmail(accessToken: string): Promise<string | undefined> {
  try {
    const r = await fetch(CONFIG.api.userinfo, { headers: { Authorization: `Bearer ${accessToken}` } });
    return r.ok ? ((await r.json()) as { email?: string }).email : undefined;
  } catch {
    return undefined;
  }
}

/** Returns a valid access token, refreshing silently when needed. */
export async function getAccessToken(): Promise<string> {
  const t = await load();
  if (!t) throw expired();
  if (t.expiresAt - 60_000 > Date.now()) return t.accessToken;
  if (!t.refreshToken) throw expired();
  try {
    const fresh = await AuthSession.refreshAsync(
      { clientId: clientId(), refreshToken: t.refreshToken },
      DISCOVERY,
    );
    const next: StoredTokens = {
      accessToken: fresh.accessToken,
      refreshToken: fresh.refreshToken ?? t.refreshToken,
      expiresAt: Date.now() + (fresh.expiresIn ?? 3600) * 1000,
      email: t.email,
    };
    await save(next);
    return next.accessToken;
  } catch {
    await SecureStore.deleteItemAsync(STORE_KEY, SECURE_OPTS);
    throw expired();
  }
}

export const isSignedIn = async (): Promise<boolean> => (await load()) !== null;
export const signedInEmail = async (): Promise<string | undefined> => (await load())?.email;

/** Revokes the grant at Google and wipes local tokens. */
export async function signOut(): Promise<void> {
  const t = await load();
  if (t) {
    try {
      await AuthSession.revokeAsync(
        { token: t.refreshToken ?? t.accessToken, clientId: clientId() },
        DISCOVERY,
      );
    } catch {
      /* offline: still wipe locally */
    }
  }
  await SecureStore.deleteItemAsync(STORE_KEY, SECURE_OPTS);
}
