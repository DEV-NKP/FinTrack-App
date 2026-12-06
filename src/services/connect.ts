import AsyncStorage from '@react-native-async-storage/async-storage';
import { signIn } from './google/auth';
import { createSheetFromTemplate } from './google/driveTemplate';
import { DriveSheet, listVisibleSheets } from './google/driveFiles';
import { DoctorReport, validateSheet } from './sheet/repository';
import type { Profile } from '@/state/session';

const KEY = 'fintrack.lastSheet.v1';
export interface Pointer {
  id: string;
  url: string;
  version?: string;
}
export type FoundSheet = DriveSheet & { version?: string };

const readMap = async (): Promise<Record<string, Pointer>> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Record<string, Pointer>;
  } catch {
    return {};
  }
};
export async function remember(email: string | undefined, p: Pointer): Promise<void> {
  if (!email) return;
  const m = await readMap();
  m[email.toLowerCase()] = p;
  await AsyncStorage.setItem(KEY, JSON.stringify(m));
}
export async function forget(email: string | undefined): Promise<void> {
  if (!email) return;
  const m = await readMap();
  delete m[email.toLowerCase()];
  await AsyncStorage.setItem(KEY, JSON.stringify(m));
}
const PKEY = 'fintrack.profiles.v1';
/** Profiles (tracked Sheets) per Google account, so signing out and in again brings every profile back. */
export async function saveProfiles(email: string | null | undefined, list: Profile[]): Promise<void> {
  if (!email) return;
  try {
    const m = JSON.parse((await AsyncStorage.getItem(PKEY)) ?? '{}') as Record<string, Profile[]>;
    m[email.toLowerCase()] = list;
    await AsyncStorage.setItem(PKEY, JSON.stringify(m));
  } catch {
    /* best effort */
  }
}
export async function recallProfiles(email: string | undefined): Promise<Profile[]> {
  if (!email) return [];
  try {
    return (
      (JSON.parse((await AsyncStorage.getItem(PKEY)) ?? '{}') as Record<string, Profile[]>)[
        email.toLowerCase()
      ] ?? []
    );
  } catch {
    return [];
  }
}
const urlOf = (id: string) => `https://docs.google.com/spreadsheets/d/${id}/edit`;
const okOrNull = async (id: string): Promise<DoctorReport | null> => {
  try {
    const r = await validateSheet(id);
    return r.ok ? r : null;
  } catch {
    return null;
  }
};

export type Outcome =
  | { kind: 'resume'; pointer: Pointer; email?: string; how: 'remembered' | 'found' }
  | { kind: 'choose'; sheets: FoundSheet[]; email?: string }
  | { kind: 'none'; email?: string };

/**
 * Sign in, then reuse an existing Sheet when there is one:
 *  1. the Sheet this Google account used last time on this phone,
 *  2. otherwise Sheets found in the user's Drive that match the template,
 *  3. otherwise report 'none' so the UI can offer to create a new one (never silently duplicates).
 */
export async function continueWithGoogle(): Promise<Outcome> {
  const { email } = await signIn();
  const remembered = email ? (await readMap())[email.toLowerCase()] : undefined;
  if (remembered) {
    const r = await okOrNull(remembered.id);
    if (r)
      return {
        kind: 'resume',
        pointer: { ...remembered, version: r.templateVersion },
        email,
        how: 'remembered',
      };
  }
  const candidates = (await listVisibleSheets()).slice(0, 8);
  const checked = await Promise.all(candidates.map(async (c) => ({ c, r: await okOrNull(c.id) })));
  const valid: FoundSheet[] = checked
    .filter((x) => x.r)
    .map((x) => ({ ...x.c, version: x.r!.templateVersion }));
  if (valid.length === 1) {
    const v = valid[0]!;
    return {
      kind: 'resume',
      pointer: { id: v.id, url: v.webViewLink ?? urlOf(v.id), version: v.version },
      email,
      how: 'found',
    };
  }
  if (valid.length > 1) return { kind: 'choose', sheets: valid, email };
  return { kind: 'none', email };
}

export async function createNewSheet(profileName?: string): Promise<Pointer> {
  const f = await createSheetFromTemplate(profileName ? `FinTrack - ${profileName}` : undefined, profileName);
  const r = await validateSheet(f.id);
  if (!r.ok)
    throw new Error(
      'The new Sheet did not match the template. Open Setup guide: "If Create from template fails".',
    );
  return { id: f.id, url: f.url, version: r.templateVersion };
}
export async function connectByUrl(id: string): Promise<{ pointer: Pointer; report: DoctorReport }> {
  const report = await validateSheet(id);
  return { pointer: { id, url: urlOf(id), version: report.templateVersion }, report };
}
