import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, TextInput, View } from 'react-native';
import { NlDraft, parseEntries } from '@/domain/nlEntry';
import { fmtDate } from '@/lib/format';
import { startVoice, VoiceLang, voiceAvailable, voiceText } from '@/lib/voice';
import { useTxActions } from '@/state/data';
import { useDerived } from '@/state/derived';
import { nlContextOf } from '@/state/nlContext';
import { usePrefs } from '@/state/prefs';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { useToast } from '@/ui/toast';

const EXAMPLES = [
  'lunch 250 bKash',
  'yesterday salary 85k city bank',
  'tea 20, rickshaw 40, lunch 250',
  'রিকশা ৫০ ক্যাশ',
  'transfer 5000 from city bank to bkash',
];
const TYPE_ICON: Record<NlDraft['type'], string> = {
  Expense: 'arrow-up-circle-outline',
  Income: 'arrow-down-circle-outline',
  Transfer: 'swap-horizontal',
  Investment: 'sprout-outline',
};

/**
 * Type or say what happened: "lunch 250 bKash", "tea 20, lunch 250", "রিকশা ৫০ ক্যাশ". The sentence is turned into transactions
 * on the phone (no internet needed), shown for checking, and saved with one tap.
 */
export default function QuickEntry() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const prefs = usePrefs();
  const { d, isLoading } = useDerived();
  const { add } = useTxActions();
  const [text, setText] = useState('');
  const [lang, setLang] = useState<VoiceLang>('en-US');
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [needSettings, setNeedSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  /** What was already in the box when listening started; the spoken words are added after it. */
  const before = useRef('');
  useEffect(() => () => stop.current?.(), []);

  const drafts = useMemo(
    () => (d && text.trim() ? parseEntries(text, nlContextOf(d, prefs)) : []),
    [d, text, prefs],
  );
  if (isLoading || !d)
    return (
      <Screen title="Quick entry" back={() => router.back()}>
        <Skeleton h={160} />
      </Screen>
    );

  const ready = drafts.filter((x) => x.complete);
  const words = [
    ...d.data.accounts.map((a) => a.name),
    ...d.data.categories.map((x) => x.name),
    ...d.data.payments.map((p) => p.name),
  ];

  const toggleVoice = async () => {
    if (listening) {
      stop.current?.();
      setListening(false);
      return;
    }
    setVoiceNote('');
    setNeedSettings(false);
    before.current = text;
    setListening(true);
    stop.current = await startVoice(lang, words, {
      onText: (t) => setText(voiceText(before.current, t)),
      onEnd: () => setListening(false),
      onBlocked: () => setNeedSettings(true),
      onError: (m) => {
        setListening(false);
        setVoiceNote(m);
      },
    });
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const x of ready) {
        await add({
          id: Crypto.randomUUID(),
          date: x.date,
          type: x.type,
          account: x.account,
          toAccount: x.toAccount,
          category: x.category,
          amount: x.amount,
          payment: x.payment,
          note: x.note,
        });
      }
      toast(ready.length === 1 ? 'Saved' : `${ready.length} transactions saved`);
      setText('');
    } finally {
      setSaving(false);
    }
  };

  const editInForm = (x: NlDraft) =>
    router.push({
      pathname: '/add',
      params: {
        type: x.type,
        amount: String(x.amount),
        note: x.note,
        account: x.account,
        toAccount: x.toAccount,
        category: x.category,
        date: x.date,
        payment: x.payment,
      },
    } as never);

  return (
    <Screen title="Quick entry" subtitle="Type or say it, we do the rest" back={() => router.back()}>
      <Card style={{ gap: 10 }}>
        <TextInput
          accessibilityLabel="Describe your transactions"
          value={text}
          onChangeText={setText}
          multiline
          autoFocus
          placeholder="e.g. lunch 250 bKash, yesterday salary 85k"
          placeholderTextColor={c.textMuted}
          style={{
            minHeight: 96,
            color: c.text,
            fontSize: 18,
            textAlignVertical: 'top',
            backgroundColor: c.surfaceAlt,
            borderRadius: radius.md,
            padding: space.md,
          }}
        />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Chip label="English" selected={lang === 'en-US'} onPress={() => setLang('en-US')} />
          <Chip label="বাংলা" selected={lang === 'bn-BD'} onPress={() => setLang('bn-BD')} />
          <View style={{ flex: 1 }} />
          <Button
            title={listening ? 'Stop' : 'Speak'}
            icon={listening ? 'stop-circle-outline' : 'microphone'}
            variant={listening ? 'danger' : 'soft'}
            onPress={() => void toggleVoice()}
            style={{ minHeight: 44 }}
          />
        </View>
        {needSettings ? (
          <Button
            title="Open app settings"
            icon="cog-outline"
            variant="soft"
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
        {voiceNote ? (
          <T v="caption" color={c.warn}>
            {voiceNote}
          </T>
        ) : null}
        {!voiceAvailable() ? (
          <T v="caption" muted>
            Voice needs the Google speech service. You can also use the microphone key on your keyboard.
          </T>
        ) : null}
      </Card>

      {!text.trim() ? (
        <>
          <SectionTitle>Try typing</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EXAMPLES.map((e) => (
              <Chip key={e} label={e} onPress={() => setText(e)} />
            ))}
          </View>
          <Banner
            tone="info"
            title="Several at once"
            body="Separate entries with commas or new lines. Add a day (yesterday, 3 days ago, 5 dec), an account or a payment method and it is picked up. Amounts like 1.5k, 2 lakh or 100+50 work too."
          />
        </>
      ) : (
        <>
          <SectionTitle>{`${drafts.length} ${drafts.length === 1 ? 'entry' : 'entries'} found`}</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {drafts.map((x, i) => (
              <View key={`${i}-${x.raw}`}>
                {i ? <Divider /> : null}
                <View style={{ gap: 6, paddingVertical: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <IconBadge
                      name={TYPE_ICON[x.type]}
                      color={x.type === 'Income' ? c.income : x.type === 'Expense' ? c.expense : c.primary}
                      size={40}
                    />
                    <View style={{ flex: 1 }}>
                      <T v="headline" numberOfLines={1}>
                        {x.note || x.type}
                      </T>
                      <T v="caption" muted numberOfLines={2}>
                        {[
                          x.type,
                          fmtDate(x.date),
                          x.type === 'Transfer' ? `${x.account} to ${x.toAccount}` : x.account,
                          x.payment,
                          x.category,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </T>
                    </View>
                    {x.complete ? (
                      <Amount value={x.type === 'Income' ? x.amount : -x.amount} v="headline" />
                    ) : (
                      <T color={c.expense}>?</T>
                    )}
                  </View>
                  {x.warnings.map((w) => (
                    <T key={w} v="caption" color={c.warn}>
                      {w}
                    </T>
                  ))}
                  <Button
                    title="Edit details"
                    variant="ghost"
                    icon="pencil-outline"
                    onPress={() => editInForm(x)}
                    style={{ minHeight: 40, alignSelf: 'flex-start' }}
                  />
                </View>
              </View>
            ))}
          </Card>
          <Button
            big
            title={ready.length > 1 ? `Save ${ready.length} transactions` : 'Save'}
            icon="check"
            onPress={() => void saveAll()}
            loading={saving}
            disabled={!ready.length}
          />
          {drafts.length > ready.length ? (
            <T v="caption" muted>
              Entries without an amount are skipped.
            </T>
          ) : null}
        </>
      )}
    </Screen>
  );
}
