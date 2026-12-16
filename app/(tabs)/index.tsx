import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { calendarEvents } from '@/domain/calendar';
import { accountIcon } from '@/domain/categoryMeta';
import { balanceSeries } from '@/domain/reports';
import { useCatStyle } from '@/features/catstyle';
import { AlertChip, Kpi, MonthNav, SyncBanner, TxRow } from '@/features/common';
import { addMonths } from '@/lib/dates';
import { fmtDate, pct, relativeDays } from '@/lib/format';
import { friendlyError } from '@/services/google/errors';
import { useDerived } from '@/state/derived';
import { usePrefs } from '@/state/prefs';
import { useSession } from '@/state/session';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from '@/ui/Icon';
import { ProfileButton } from '@/ui/ProfileSwitcher';
import {
  Amount,
  Banner,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  Pill,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  Skeleton,
  T,
} from '@/ui/primitives';
import { Ring, Sparkline } from '@/ui/charts';
import { PayoutsCard } from '@/features/PayoutsCard';
import { DuesCard } from '@/features/DuesCard';
import { ForecastCard } from '@/features/ForecastCard';

/** One of the three small cards under the main balance (Net worth / Invested / Loans). */
function SummaryColumn({
  label,
  value,
  color,
  onPress,
}: {
  label: string;
  value: number;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Card
      onPress={onPress}
      style={{ flex: 1, gap: 4, paddingHorizontal: space.md, paddingVertical: space.md }}
    >
      <T v="caption" muted numberOfLines={1}>
        {label}
      </T>
      <Amount value={value} v="headline" color={color} opts={{ compact: true }} />
    </Card>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { c } = useTheme();
  const router = useRouter();
  const go = (p: string) => router.push(p as never);
  const cs = useCatStyle();
  const { d, isLoading, error, refetch, isRefetching } = useDerived();
  const profiles = useSession((x) => x.profiles);
  const activeId = useSession((x) => x.activeProfileId);
  const activeProfile = profiles.find((p) => p.id === activeId);
  const { hideAmounts, set, mode } = usePrefs();
  const simple = mode === 'simple';
  if (isLoading || !d) {
    const fe = error ? friendlyError(error) : null;
    return (
      <Screen title="FinTrack">
        {fe ? (
          <EmptyState
            icon="cloud-off-outline"
            title={fe.title}
            body={fe.message}
            action={<Button title="Try again" onPress={() => void refetch()} />}
          />
        ) : (
          <>
            <Skeleton h={150} />
            <Skeleton />
            <Skeleton />
          </>
        )}
      </Screen>
    );
  }
  const months = Array.from({ length: 6 }, (_, i) =>
    addMonths(`${d.today.slice(0, 7)}-01`, i - 5).slice(0, 7),
  );
  const series = balanceSeries(d.data.accounts, d.txs, months);
  const risky = d.budget.filter((b) => b.status === 'EXCEEDED' || b.status === 'Warning').slice(0, 3);
  const upcoming = calendarEvents({
    recurring: d.recurring,
    loans: d.loans,
    investments: d.investments,
    goals: d.goals,
    from: d.today,
    to: new Date(Date.parse(d.today) + 14 * 86_400_000).toISOString().slice(0, 10),
  }).slice(0, 4);
  const nextPay = d.recurring
    .filter((r) => r.type === 'Income')
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))[0];
  const safeTone = d.safe.safe < 0 ? c.expense : c.income;
  const quick = (label: string, icon: string, type: string, color: string) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => go(`/add?type=${type}`)}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
    >
      <IconBadge name={icon} color={color} size={simple ? 64 : 52} />
      <T v="caption" style={{ textAlign: 'center' }}>
        {label}
      </T>
    </Pressable>
  );
  return (
    <Screen
      title={`${greeting()}`}
      subtitle={
        profiles.length > 1 && activeProfile
          ? `${activeProfile.name}'s money today`
          : 'Here is your money today'
      }
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
      action={
        <>
          <ProfileButton />
          <IconButton
            icon={hideAmounts ? 'eye-off-outline' : 'eye-outline'}
            label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
            onPress={() => set({ hideAmounts: !hideAmounts })}
          />
        </>
      }
    >
      <SyncBanner />
      {/* Bank & cash first: it is the money you can spend. Tap to open accounts and wallets. */}
      <Card tint={c.primary} onPress={() => go('/entity/accounts')} style={{ gap: 6, borderWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="caption" color={c.onPrimary} style={{ opacity: 0.85 }}>
            {simple ? 'MONEY YOU HAVE' : 'BANK & CASH'}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <T v="caption" color={c.onPrimary} style={{ opacity: 0.85 }}>
              Accounts
            </T>
            <Icon name="chevron-right" size={18} color={c.onPrimary} />
          </View>
        </View>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}
        >
          <Amount value={d.totalBalance} v="display" color={c.onPrimary} />
          <Sparkline values={series} color={c.onPrimary} width={110} height={44} />
        </View>
      </Card>

      {/* Each figure gets its own column so labels never run together. */}
      {!simple ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <SummaryColumn label="Net worth" value={d.netWorth} onPress={() => go('/networth')} />
          <SummaryColumn
            label="Invested"
            value={d.investValue}
            color={c.invest}
            onPress={() => go('/entity/investments')}
          />
          <SummaryColumn
            label="Loans"
            value={-d.loanOut}
            color={d.loanOut > 0 ? c.expense : undefined}
            onPress={() => go('/entity/loans')}
          />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: space.md }}>
        {quick(simple ? 'Money in' : 'Income', 'arrow-down-bold-circle-outline', 'Income', c.income)}
        {quick(simple ? 'Money out' : 'Expense', 'arrow-up-bold-circle-outline', 'Expense', c.expense)}
        {quick('Transfer', 'swap-horizontal-circle-outline', 'Transfer', c.info)}
        {!simple ? quick('Invest', 'sprout-outline', 'Investment', c.invest) : null}
      </View>
      <Button
        title="Type or speak an entry"
        icon="microphone-outline"
        variant="soft"
        onPress={() => go('/quick')}
      />

      <DuesCard d={d} />
      <PayoutsCard d={d} />
      {!simple ? <ForecastCard d={d} /> : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <AlertChip
          label="budgets exceeded"
          count={d.alerts.budgetsExceeded}
          to="/budgets"
          icon="chart-donut"
        />
        <AlertChip
          label="payments to confirm"
          count={d.alerts.duePayments}
          to="/dues"
          icon="clipboard-alert-outline"
        />
        <AlertChip label="bills / EMIs due" count={d.alerts.billsDue} to="/calendar" icon="calendar-alert" />
        <AlertChip
          label="investments maturing"
          count={d.alerts.investDue}
          to="/entity/investments"
          icon="sprout-outline"
        />
        <AlertChip
          label="entries need a look"
          count={d.alerts.txIssues}
          to="/doctor"
          icon="alert-circle-outline"
        />
      </View>

      <MonthNav />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Kpi label={simple ? 'Money in' : 'Income'} value={d.totals.income} tone="income" icon="arrow-down" />
        <Kpi
          label={simple ? 'Money out' : 'Expenses'}
          value={d.totals.expense}
          tone="expense"
          icon="arrow-up"
        />
        <Kpi label={simple ? 'Left over' : 'Net savings'} value={d.totals.net} icon="piggy-bank-outline" />
        <Card style={{ flex: 1, minWidth: '47%', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="percent-outline" size={16} color={c.textMuted} />
            <T v="caption" muted>
              Savings rate
            </T>
          </View>
          <T v="title" color={d.totals.income && d.totals.savingsRate >= d.cfg.saveRate ? c.income : c.warn}>
            {d.totals.income ? pct(d.totals.savingsRate) : '-'}
          </T>
          <T v="caption" muted>
            target {pct(d.cfg.saveRate)}
          </T>
        </Card>
      </View>

      <Card
        onPress={() => go('/income')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
      >
        <IconBadge name="cash-plus" color={c.income} size={48} />
        <View style={{ flex: 1 }}>
          <T v="caption" muted>
            NEXT PAYDAY
          </T>
          {nextPay ? (
            <>
              <T v="headline">
                {nextPay.name} ·{' '}
                <T v="headline" color={c.income}>
                  {relativeDays(nextPay.daysUntil)}
                </T>
              </T>
              <T v="caption" muted>
                {fmtDate(nextPay.nextDue)}
              </T>
            </>
          ) : (
            <T muted>Add your salary so it shows up here</T>
          )}
        </View>
        {nextPay ? (
          <Amount value={nextPay.amount} v="headline" tone="income" opts={{ compact: true }} />
        ) : (
          <Icon name="chevron-right" size={22} color={c.textMuted} />
        )}
      </Card>

      {!simple ? (
        <Card
          onPress={() => go('/insights')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}
        >
          <Ring
            progress={d.safe.safe <= 0 ? 0 : Math.min(1, d.safe.perDay / Math.max(1, d.totals.expense / 30))}
            color={safeTone}
            size={96}
          >
            <T v="caption" muted>
              per day
            </T>
            <Amount value={d.safe.perDay} opts={{ compact: true }} />
          </Ring>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" muted>
              SAFE TO SPEND
            </T>
            <Amount value={d.safe.safe} v="title" color={safeTone} />
            <T v="caption" muted>
              until your next income in {d.safe.daysToIncome} days
              {d.safe.dueBeforeIncome ? ', after upcoming bills' : ''}
            </T>
          </View>
        </Card>
      ) : null}

      {upcoming.length ? (
        <>
          <SectionTitle
            icon="calendar-month-outline"
            action={<Button title="Calendar" variant="ghost" onPress={() => go('/calendar')} />}
          >
            Coming up
          </SectionTitle>
          <Card>
            {upcoming.map((e, i) => (
              <View key={`${e.date}${e.title}${i}`}>
                {i ? <Divider /> : null}
                <Row
                  title={e.title}
                  subtitle={`${fmtDate(e.date)} · ${relativeDays(Math.round((Date.parse(e.date) - Date.parse(d.today)) / 86_400_000))}`}
                  left={
                    <IconBadge
                      name={
                        e.kind === 'income'
                          ? 'cash-plus'
                          : e.kind === 'emi'
                            ? 'bank-outline'
                            : e.kind === 'maturity'
                              ? 'sprout-outline'
                              : e.kind === 'goal'
                                ? 'flag-checkered'
                                : 'calendar-sync-outline'
                      }
                      color={e.kind === 'income' ? c.income : c.accent}
                      size={38}
                    />
                  }
                  right={<Amount value={e.amount} tone="auto" opts={{ sign: true, compact: true }} />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {!simple ? (
        <>
          <SectionTitle
            icon="wallet-outline"
            action={<Button title="Manage" variant="ghost" onPress={() => go('/entity/accounts')} />}
          >
            Accounts
          </SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.md }}
          >
            {d.data.accounts.map((a) => (
              <Card key={a.row} onPress={() => go('/entity/accounts')} style={{ width: 158, gap: 6 }}>
                <IconBadge name={accountIcon(a.type, a.name)} color={c.primary} size={36} />
                <T v="headline" numberOfLines={1}>
                  {a.name}
                </T>
                <Amount value={d.balances[a.name] ?? 0} v="title" tone="auto" opts={{ compact: true }} />
              </Card>
            ))}
          </ScrollView>
        </>
      ) : null}

      {risky.length ? (
        <>
          <SectionTitle
            icon="chart-donut"
            action={<Button title="Budgets" variant="ghost" onPress={() => go('/budgets')} />}
          >
            Budgets at risk
          </SectionTitle>
          <Card style={{ gap: space.md }}>
            {risky.map((b) => (
              <View key={b.category} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Icon name={cs.icon(b.category)} size={18} color={cs.color(b.category)} />
                    <T v="headline">{b.category}</T>
                  </View>
                  <Pill
                    label={b.status === 'EXCEEDED' ? 'Over budget' : pct(b.used ?? 0)}
                    tone={b.status === 'EXCEEDED' ? 'bad' : 'warn'}
                  />
                </View>
                <ProgressBar value={b.used ?? 0} status={b.status === 'EXCEEDED' ? 'bad' : 'warn'} />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {!simple && d.anomalies[0] ? (
        <Banner
          tone="warn"
          title="Unusual spending noticed"
          body={`${d.anomalies[0].tx.note || d.anomalies[0].tx.category}: ${d.anomalies[0].reason}`}
          action={
            <Pressable onPress={() => go('/insights')}>
              <T v="headline" color={c.accent}>
                See insights
              </T>
            </Pressable>
          }
        />
      ) : null}

      <SectionTitle
        icon="history"
        action={<Button title="See all" variant="ghost" onPress={() => go('/(tabs)/transactions')} />}
      >
        Recent
      </SectionTitle>
      <Card>
        {d.txs.length ? (
          d.txs.slice(0, simple ? 5 : 6).map((t, i) => (
            <View key={t.id || t.row}>
              {i ? <Divider /> : null}
              <TxRow t={t} rules={d.data.keywords} onPress={() => go(`/add?id=${t.id}`)} />
            </View>
          ))
        ) : (
          <EmptyState
            icon="plus-circle-outline"
            title="No transactions yet"
            body="Tap the orange + button to add your first one."
          />
        )}
      </Card>
    </Screen>
  );
}
