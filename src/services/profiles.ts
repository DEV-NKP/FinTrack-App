import { newProfileId, Profile, ProfilePrefs, useSession } from '@/state/session';
import { usePrefs } from '@/state/prefs';
import { remember, saveProfiles } from './connect';

const snapshot = (): ProfilePrefs => {
  const p = usePrefs.getState();
  return {
    defaultAccount: p.defaultAccount,
    defaultPayment: p.defaultPayment,
    safeExclude: p.safeExclude,
    categoryMeta: p.categoryMeta,
  };
};
const apply = (x?: ProfilePrefs) =>
  usePrefs
    .getState()
    .set({
      defaultAccount: x?.defaultAccount ?? '',
      defaultPayment: x?.defaultPayment ?? '',
      safeExclude: x?.safeExclude ?? [],
      categoryMeta: x?.categoryMeta ?? {},
    });

/** Keeps each Google account's profile list on the phone up to date. Call once at app start. */
export function startProfileSync(): () => void {
  return useSession.subscribe((s, prev) => {
    if (s.email && s.profiles !== prev.profiles) void saveProfiles(s.email, s.profiles);
  });
}

/** Make another profile (Sheet) the active one. Choices that depend on the Sheet's own account names move with the profile. */
export function activateProfile(profileId: string): void {
  const s = useSession.getState();
  if (profileId === s.activeProfileId) return;
  const target = s.profiles.find((p) => p.id === profileId);
  if (!target) return;
  if (s.activeProfileId) s.setProfilePrefs(s.activeProfileId, snapshot());
  s.switchProfile(profileId);
  apply(target.prefs);
  void remember(s.email ?? undefined, {
    id: target.spreadsheetId,
    url: target.url,
    version: target.templateVersion,
  });
}

/** Add a Sheet as a new profile and switch to it. `fresh` = a brand-new Sheet, so the first-run setup screen runs for it. */
export function addProfile(
  name: string,
  pointer: { id: string; url: string; version?: string },
  fresh: boolean,
): Profile | undefined {
  const s = useSession.getState();
  if (s.activeProfileId) s.setProfilePrefs(s.activeProfileId, snapshot());
  const exists = useSession.getState().profiles.find((p) => p.spreadsheetId === pointer.id);
  useSession.getState().connect(pointer.id, pointer.url, s.email ?? undefined, pointer.version, name);
  apply(exists?.prefs);
  if (fresh) usePrefs.getState().set({ onboarded: false });
  void remember(s.email ?? undefined, pointer);
  return useSession.getState().profiles.find((p) => p.spreadsheetId === pointer.id);
}
export { newProfileId };
