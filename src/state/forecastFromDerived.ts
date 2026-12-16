import { buildCashForecast, CashForecast, suggestInvestments, Suggestion } from '@/domain/cashflow';
import type { Derived } from './buildDerived';

/** The 90-day forecast for the open Sheet, built from the data the screens already have. */
export function forecastOf(d: Derived, buffer: number, days = 90): CashForecast {
  return buildCashForecast({
    today: d.today,
    days,
    startBalance: d.totalBalance,
    buffer,
    txs: d.txs,
    recurring: d.recurring,
    loans: d.loans,
    investments: d.investments,
    links: d.links,
    scheduled: [...d.schedule.dues, ...d.schedule.autos, ...d.schedule.future],
    payoutDues: d.payoutDues,
  });
}

/** Investment ideas based on that forecast. */
export function suggestionsOf(
  d: Derived,
  f: CashForecast,
  assumedRate: number,
  fmt: (n: number) => string,
): Suggestion[] {
  return suggestInvestments({
    forecast: f,
    txs: d.txs,
    investments: d.investments,
    links: d.links,
    payoutDues: d.payoutDues,
    emergencyFundSaved: d.data.emergencyFundSaved,
    emergencyMonths: d.cfg.efMonths,
    assumedRate,
    fmt,
  });
}
