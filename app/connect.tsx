import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { palette, radius, space, type } from '@/theme/tokens';
import { signIn, signedInEmail } from '@/services/google/auth';
import { createSheetFromTemplate } from '@/services/google/driveTemplate';
import { parseSpreadsheetId } from '@/services/google/sheetsApi';
import { DoctorIssue, validateSheet } from '@/services/sheet/repository';
import { useSession } from '@/state/session';

// MINIMAL FUNCTIONAL SCREEN - Phase 1 redesigns it (onboarding carousel, Sheet Doctor repair UI, animations).
export default function Connect() {
  const c = palette.light;
  const connect = useSession((s) => s.connect);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<DoctorIssue[]>([]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null); setIssues([]);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  const useExisting = () => run(async () => {
    const id = parseSpreadsheetId(url);
    if (!id) throw new Error('That does not look like a Google Sheets link.');
    await signIn();
    const report = await validateSheet(id);
    setIssues(report.issues);
    if (!report.ok) throw new Error('This sheet does not match the Finance Tracker template.');
    connect(id, `https://docs.google.com/spreadsheets/d/${id}/edit`, await signedInEmail());
  });

  const createNew = () => run(async () => {
    await signIn();
    const { id, url: u } = await createSheetFromTemplate();
    const report = await validateSheet(id);
    setIssues(report.issues);
    if (!report.ok) throw new Error('The new sheet did not validate. Check Drive conversion (docs/OPENCODE.md, Phase 1).');
    connect(id, u, await signedInEmail());
  });

  const btn = { backgroundColor: c.primary, borderRadius: radius.lg, padding: space.lg, alignItems: 'center' as const };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: space.xl, gap: space.lg }}>
      <Text style={{ ...type.display, color: c.text }}>Your money.{'\n'}Your Google Sheet.</Text>
      <Text style={{ ...type.body, color: c.textMuted }}>Everything is stored in a Sheet in your own Drive - no other database.</Text>
      <Pressable onPress={createNew} disabled={busy} style={btn}><Text style={{ ...type.headline, color: c.onPrimary }}>Create a new sheet from template</Text></Pressable>
      <Text style={{ ...type.caption, color: c.textMuted, textAlign: 'center' }}>or connect an existing sheet</Text>
      <TextInput value={url} onChangeText={setUrl} placeholder="Paste Google Sheet URL" autoCapitalize="none" autoCorrect={false}
        style={{ backgroundColor: c.surface, borderRadius: radius.md, padding: space.lg, borderWidth: 1, borderColor: c.border, color: c.text }} />
      <Pressable onPress={useExisting} disabled={busy || !url} style={{ ...btn, backgroundColor: c.surfaceAlt }}>
        <Text style={{ ...type.headline, color: c.text }}>Connect this sheet</Text>
      </Pressable>
      {busy && <ActivityIndicator />}
      {error && <Text style={{ color: c.expense }}>{error}</Text>}
      {issues.map((i, k) => <Text key={k} style={{ color: i.level === 'error' ? c.expense : c.warn }}>{i.message}</Text>)}
      <View />
    </SafeAreaView>
  );
}
