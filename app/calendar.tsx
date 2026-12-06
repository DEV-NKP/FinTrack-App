import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { calendarEvents, CalEvent } from '@/domain/calendar';
import { addMonths } from '@/lib/dates';
import { fmtDate, monthLabel, relativeDays } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useTheme } from '@/theme/useTheme';
import { IconBadge } from '@/ui/Icon';
import {
  Amount,
  Card,
  Divider,
  EmptyState,
  IconButton,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';

const ICON: Record<CalEvent['kind'], string> = {
  income: 'cash-plus',
  bill: 'calendar-sync-outline',
  investment: 'sprout-outline',
  emi: 'bank-outline',
  maturity: 'sprout-outline',
  goal: 'flag-checkered',
};

export default function CalendarScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const { d, isLoading } = useDerived();
  const [ym, setYm] = useState(new Date().toISOString().slice(0, 7));
  const [sel, setSel] = useState<string>('');
  const color = (k: CalEvent['kind']) =>
    k === 'income' ? c.income : k === 'maturity' ? c.invest : k === 'goal' ? c.info : c.accent;
  const events = useMemo(
    () =>
      d
        ? calendarEvents({
            recurring: d.recurring,
            loans: d.loans,
            investments: d.investments,
            goals: d.goals,
            from: `${ym}-01`,
            to: addMonths(`${ym}-01`, 1).slice(0, 10),
          }).filter((e) => e.date.startsWith(ym))
        : [],
    [d, ym],
  );
  const next30 = useMemo(
    () =>
      d
        ? calendarEvents({
            recurring: d.recurring,
            loans: d.loans,
            investments: d.investments,
            goals: d.goals,
            from: d.today,
            to: new Date(Date.parse(d.today) + 30 * 86_400_000).toISOString().slice(0, 10),
          })
        : [],
    [d],
  );
  if (isLoading || !d)
    return (
      <Screen title="Money calendar" back={() => router.back()}>
        <Skeleton h={300} />
      </Screen>
    );
  const y = Number(ym.slice(0, 4)),
    m = Number(ym.slice(5, 7));
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array(first).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const by = new Map<string, CalEvent[]>();
  for (const e of events) (by.get(e.date) ?? by.set(e.date, []).get(e.date)!).push(e);
  const shown = sel ? (by.get(sel) ?? []) : [];
  return (
    <Screen title="Money calendar" subtitle="Pay days, bills, EMIs, maturities" back={() => router.back()}>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton
            icon="chevron-left"
            label="Previous month"
            onPress={() => {
              setYm(addMonths(`${ym}-01`, -1).slice(0, 7));
              setSel('');
            }}
          />
          <T v="headline">{monthLabel(ym)}</T>
          <IconButton
            icon="chevron-right"
            label="Next month"
            onPress={() => {
              setYm(addMonths(`${ym}-01`, 1).slice(0, 7));
              setSel('');
            }}
          />
        </View>
        <View style={{ flexDirection: 'row' }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <T v="caption" muted>
                {x}
              </T>
            </View>
          ))}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row' }}>
            {cells.slice(w * 7, w * 7 + 7).map((day, i) => {
              const iso = day ? `${ym}-${String(day).padStart(2, '0')}` : '';
              const ev = iso ? by.get(iso) : undefined;
              const isToday = iso === d.today;
              const isSel = iso === sel;
              return (
                <Pressable
                  key={i}
                  disabled={!day}
                  accessibilityRole="button"
                  accessibilityLabel={day ? `${day}, ${ev?.length ?? 0} events` : undefined}
                  onPress={() => setSel(isSel ? '' : iso)}
                  style={{
                    flex: 1,
                    aspectRatio: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: isSel ? c.primary : isToday ? c.surfaceAlt : 'transparent',
                    borderWidth: isToday && !isSel ? 1 : 0,
                    borderColor: c.primary,
                  }}
                >
                  {day ? (
                    <>
                      <T v="caption" color={isSel ? c.onPrimary : c.text}>
                        {day}
                      </T>
                      <View style={{ flexDirection: 'row', gap: 2, height: 6, marginTop: 2 }}>
                        {(ev ?? []).slice(0, 3).map((e, k) => (
                          <View
                            key={k}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 3,
                              backgroundColor: isSel ? c.onPrimary : color(e.kind),
                            }}
                          />
                        ))}
                      </View>
                    </>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>
      {sel ? (
        <>
          <SectionTitle>{fmtDate(sel)}</SectionTitle>
          <Card>
            {shown.length ? (
              shown.map((e, i) => (
                <View key={i}>
                  {i ? <Divider /> : null}
                  <Row
                    title={e.title}
                    left={<IconBadge name={ICON[e.kind]} color={color(e.kind)} size={38} />}
                    right={<Amount value={e.amount} tone="auto" opts={{ sign: true }} />}
                  />
                </View>
              ))
            ) : (
              <T muted>Nothing scheduled this day.</T>
            )}
          </Card>
        </>
      ) : null}
      <SectionTitle icon="timeline-clock-outline">Next 30 days</SectionTitle>
      {next30.length === 0 ? (
        <EmptyState
          icon="calendar-blank-outline"
          title="Nothing coming up"
          body="Add bills, salary, loans or investments and they will appear here."
        />
      ) : (
        <Card>
          {next30.map((e, i) => (
            <View key={i}>
              {i ? <Divider /> : null}
              <Row
                title={e.title}
                subtitle={`${fmtDate(e.date)} · ${relativeDays(Math.round((Date.parse(e.date) - Date.parse(d.today)) / 86_400_000))}`}
                left={<IconBadge name={ICON[e.kind]} color={color(e.kind)} size={38} />}
                right={<Amount value={e.amount} tone="auto" opts={{ sign: true, compact: true }} />}
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
