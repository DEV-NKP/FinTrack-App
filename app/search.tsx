import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { accountIcon } from '@/domain/categoryMeta';
import { mk, searchItems, SearchItem } from '@/domain/search';
import { useCatStyle } from '@/features/catstyle';
import { PAGES } from '@/features/pages';
import { fmtDate } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from '@/ui/Icon';
import { Card, Chip, Divider, EmptyState, IconButton, Row, SectionTitle, T } from '@/ui/primitives';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAvoid, KScrollView } from '@/lib/keyboard';

const KIND_LABEL: Record<SearchItem['kind'], string> = {
  page: 'Features & pages',
  account: 'Accounts',
  category: 'Categories',
  transaction: 'Transactions',
  recurring: 'Bills & income',
  goal: 'Goals',
  loan: 'Loans',
  investment: 'Investments',
};
const SUGGEST = [
  'salary',
  'bank charge',
  'notification',
  'budget',
  'balance',
  'dark mode',
  'text size',
  'export',
  'loan',
  'calendar',
];

export default function Search() {
  const { c } = useTheme();
  const router = useRouter();
  const cs = useCatStyle();
  const { d } = useDerived();
  const taxOn = usePrefs((x) => x.taxEnabled);
  const zakatOn = usePrefs((x) => x.zakatEnabled);
  const [q, setQ] = useState('');
  const index = useMemo(() => {
    const items: SearchItem[] = PAGES.filter(
      (p) => !p.feature || (p.feature === 'tax' ? taxOn : zakatOn),
    ).map((p) =>
      mk({
        kind: 'page',
        title: p.title,
        subtitle: p.desc,
        route: p.route,
        icon: p.icon,
        color: p.color,
        extra: p.keywords,
        boost: 2,
      }),
    );
    if (!d) return items;
    for (const a of d.data.accounts)
      items.push(
        mk({
          kind: 'account',
          title: a.name,
          subtitle: `${a.type} · balance ${Math.round(d.balances[a.name] ?? 0)}`,
          route: '/entity/accounts',
          icon: accountIcon(a.type, a.name),
          color: c.primary,
        }),
      );
    for (const x of d.data.categories)
      items.push(
        mk({
          kind: 'category',
          title: x.name,
          subtitle: `${x.type}${x.budget ? ` · budget ${x.budget}` : ''}`,
          route: '/entity/categories',
          icon: cs.icon(x.name),
          color: cs.color(x.name),
        }),
      );
    for (const r of d.recurring)
      items.push(
        mk({
          kind: 'recurring',
          title: r.name,
          subtitle: `${r.type} · ${r.frequency} · next ${fmtDate(r.nextDue)} · ${r.amount}`,
          route: '/entity/recurring',
          icon: r.type === 'Income' ? 'cash-plus' : 'calendar-sync-outline',
          color: r.type === 'Income' ? c.income : c.accent,
        }),
      );
    for (const g of d.goals)
      items.push(
        mk({
          kind: 'goal',
          title: g.name,
          subtitle: `${Math.round(g.progress * 100)}% saved`,
          route: '/entity/goals',
          icon: 'flag-checkered',
          color: c.income,
        }),
      );
    for (const l of d.loans)
      items.push(
        mk({
          kind: 'loan',
          title: l.name,
          subtitle: `EMI ${Math.round(l.emi)}`,
          route: '/entity/loans',
          icon: 'bank-outline',
          color: c.expense,
        }),
      );
    for (const i of d.investments)
      items.push(
        mk({
          kind: 'investment',
          title: i.name,
          subtitle: `${i.type} · matures ${fmtDate(i.maturity)}`,
          route: '/entity/investments',
          icon: 'sprout-outline',
          color: c.invest,
        }),
      );
    for (const t of d.txs.slice(0, 600))
      items.push(
        mk({
          kind: 'transaction',
          title: t.note || t.category || t.type,
          subtitle: `${fmtDate(t.date)} · ${t.account} · ${t.amount}`,
          route: `/add?id=${t.id}`,
          icon:
            t.type === 'Income'
              ? 'arrow-down-circle-outline'
              : t.type === 'Expense'
                ? cs.icon(t.category || 'x')
                : 'swap-horizontal',
          color: t.type === 'Income' ? c.income : c.textMuted,
          extra: `${t.category} ${t.amount} ${t.type}`,
        }),
      );
    return items;
  }, [d, cs, c]);
  const results = useMemo(() => searchItems(index, q), [index, q]);
  const kinds = (Object.keys(KIND_LABEL) as SearchItem['kind'][]).filter((k) =>
    results.some((r) => r.kind === k),
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.sm, gap: 4 }}>
        <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} size={28} />
        <View
          style={{
            flex: 1,
            backgroundColor: c.surfaceAlt,
            borderRadius: radius.lg,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: space.md,
            minHeight: 50,
            gap: 8,
          }}
        >
          <Icon name="magnify" size={22} color={c.textMuted} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="Search features, accounts, transactions…"
            placeholderTextColor={c.textMuted}
            accessibilityLabel="Search"
            returnKeyType="search"
            style={{ flex: 1, color: c.text, fontSize: 16 }}
          />
          {q ? (
            <Pressable accessibilityLabel="Clear search" onPress={() => setQ('')} hitSlop={10}>
              <Icon name="close-circle" size={20} color={c.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <KeyboardAvoid>
        <KScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 80 }}>
          {!q.trim() ? (
            <>
              <SectionTitle icon="lightbulb-on-outline">Try searching for</SectionTitle>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {SUGGEST.map((s) => (
                  <Chip key={s} label={s} onPress={() => setQ(s)} />
                ))}
              </View>
            </>
          ) : results.length === 0 ? (
            <EmptyState
              icon="text-search"
              title="Nothing found"
              body="Try a simpler word, like salary, loan, bank or budget."
            />
          ) : (
            kinds.map((k) => (
              <View key={k} style={{ gap: space.sm }}>
                <SectionTitle>{KIND_LABEL[k]}</SectionTitle>
                <Card style={{ paddingVertical: 2 }}>
                  {results
                    .filter((r) => r.kind === k)
                    .slice(0, 12)
                    .map((r, i) => (
                      <React.Fragment key={`${r.route}${r.title}${i}`}>
                        {i ? <Divider /> : null}
                        <Row
                          title={r.title}
                          subtitle={r.subtitle}
                          left={
                            <IconBadge
                              name={r.icon}
                              color={r.color ?? c.primary}
                              size={38}
                              round={r.kind !== 'page'}
                            />
                          }
                          chevron
                          onPress={() => router.push(r.route as never)}
                        />
                      </React.Fragment>
                    ))}
                </Card>
              </View>
            ))
          )}
        </KScrollView>
      </KeyboardAvoid>
    </SafeAreaView>
  );
}
