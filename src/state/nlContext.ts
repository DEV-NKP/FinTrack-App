import type { NlContext } from '@/domain/nlEntry';
import type { Derived } from './buildDerived';
import type { Prefs } from './prefs';

/** What the sentence parser needs to know about this Sheet: accounts, payment methods, categories and keyword rules. */
export function nlContextOf(d: Derived, prefs: Pick<Prefs, 'defaultAccount' | 'defaultPayment'>): NlContext {
  return {
    today: d.today,
    accounts: d.data.accounts,
    payments: d.data.payments,
    categories: d.data.categories,
    rules: d.data.keywords,
    defaultAccount: prefs.defaultAccount || d.data.accounts[0]?.name || '',
    defaultPayment: prefs.defaultPayment || '',
  };
}
