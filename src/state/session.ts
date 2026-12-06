import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { afterRemove, upsertProfile } from '@/domain/profiles';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Per-profile choices that only make sense for one Sheet (account / category names differ between Sheets). */
export interface ProfilePrefs {
  defaultAccount?: string;
  defaultPayment?: string;
  safeExclude?: string[];
  categoryMeta?: Record<string, { icon?: string; color?: string }>;
}
/** One tracked Sheet. "Niloy" and "Dipanwita" are two profiles = two Sheets in the same Google Drive. */
export interface Profile {
  id: string;
  name: string;
  spreadsheetId: string;
  url: string;
  templateVersion?: string;
  prefs?: ProfilePrefs;
}

interface SessionState {
  /** The ACTIVE profile's Sheet. The rest of the app only ever reads these three, so switching profile just changes them. */
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  email: string | null;
  templateVersion: string | null;
  profiles: Profile[];
  activeProfileId: string | null;
  /** Add (or re-activate, if the Sheet is already a profile) and make it the active profile. */
  connect: (id: string, url: string, email?: string, version?: string, name?: string) => void;
  /** Re-load the profile list a Google account had on this phone before it signed out. */
  restoreProfiles: (list: Profile[]) => void;
  switchProfile: (profileId: string) => void;
  renameProfile: (profileId: string, name: string) => void;
  setProfilePrefs: (profileId: string, prefs: ProfilePrefs) => void;
  /** Removes the profile from this phone only. The Sheet in Drive is untouched. */
  removeProfile: (profileId: string) => void;
  disconnect: () => void;
}

export const newProfileId = (): string =>
  `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const point = (p: Profile | undefined) => ({
  spreadsheetId: p?.spreadsheetId ?? null,
  spreadsheetUrl: p?.url ?? null,
  templateVersion: p?.templateVersion ?? null,
  activeProfileId: p?.id ?? null,
});

/** Only non-secret pointers live here. OAuth tokens are in SecureStore; all finance data lives in the Sheets. */
export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      spreadsheetId: null,
      spreadsheetUrl: null,
      email: null,
      templateVersion: null,
      profiles: [],
      activeProfileId: null,
      connect: (id, url, email, version, name) => {
        const s = get();
        const r = upsertProfile(s.profiles, {
          id: newProfileId(),
          spreadsheetId: id,
          url,
          templateVersion: version,
          name,
        });
        set({ ...point(r.profile), email: email ?? s.email, profiles: r.list });
      },
      restoreProfiles: (list) => {
        const s = get();
        const known = new Set(s.profiles.map((p) => p.spreadsheetId));
        set({ profiles: [...s.profiles, ...list.filter((p) => !known.has(p.spreadsheetId))] });
      },
      switchProfile: (pid) => {
        const p = get().profiles.find((x) => x.id === pid);
        if (p) set(point(p));
      },
      renameProfile: (pid, name) =>
        set({
          profiles: get().profiles.map((p) => (p.id === pid ? { ...p, name: name.trim() || p.name } : p)),
        }),
      setProfilePrefs: (pid, prefs) =>
        set({ profiles: get().profiles.map((p) => (p.id === pid ? { ...p, prefs } : p)) }),
      removeProfile: (pid) => {
        const s = get();
        const r = afterRemove(s.profiles, s.activeProfileId, pid);
        if (s.activeProfileId === pid) set({ profiles: r.list, ...point(r.active) });
        else set({ profiles: r.list });
      },
      disconnect: () =>
        set({
          spreadsheetId: null,
          spreadsheetUrl: null,
          email: null,
          templateVersion: null,
          profiles: [],
          activeProfileId: null,
        }),
    }),
    {
      name: 'fintrack.session.v1',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      // v1 -> v2: a phone that already had one connected Sheet keeps it as its first profile.
      migrate: (old) => {
        const o = (old ?? {}) as Partial<SessionState>;
        if (o.spreadsheetId && !o.profiles?.length) {
          const p: Profile = {
            id: newProfileId(),
            name: 'My money',
            spreadsheetId: o.spreadsheetId,
            url: o.spreadsheetUrl ?? '',
            templateVersion: o.templateVersion ?? undefined,
          };
          return { ...o, profiles: [p], activeProfileId: p.id } as SessionState;
        }
        return { profiles: [], activeProfileId: null, ...o } as SessionState;
      },
    },
  ),
);
