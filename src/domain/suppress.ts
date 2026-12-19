import { InvestmentLink, SchedulePlan } from '@/types';
import type { Investment } from '@/types';
import { implicitDpsLink, isDpsInvestment, linkKey, sourceOf } from './investmentLinks';
import { parseAutoId } from './sources';

/**
 * When the user deletes (or skips) an automatic transaction it must not come back. The id is remembered in the list
 * `suppressed` of the investment link or payment plan that created it; the planners never create a suppressed id.
 */
export interface Owned {
  links: Record<string, InvestmentLink>;
  plans: Record<string, SchedulePlan>;
}
export type Change =
  { kind: 'link'; key: string; value: InvestmentLink } | { kind: 'plan'; key: string; value: SchedulePlan };

const MAX_REMEMBERED = 300;
const toggle = (list: string[] | undefined, id: string, on: boolean): string[] => {
  const without = (list ?? []).filter((x) => x !== id);
  return on ? [...without, id].slice(-MAX_REMEMBERED) : without;
};

/** Returns the updated data and what to save, or `change: null` when the id is not an automatic one (or its source is gone). */
export function suppressId(
  data: Owned,
  txId: string,
  on: boolean,
  /** Needed to skip a DPS instalment when the DPS has no saved link yet (it is tracked without one). */
  investments: Investment[] = [],
): { data: Owned; change: Change | null } {
  const parsed = parseAutoId(txId);
  if (!parsed) return { data, change: null };

  if (parsed.kind === 'goal' || parsed.kind === 'rec') {
    const found = Object.entries(data.plans).find(([, p]) => p.sourceId === parsed.sourceId);
    if (!found) return { data, change: null };
    const [key, plan] = found;
    const value = { ...plan, suppressed: toggle(plan.suppressed, txId, on) };
    return {
      data: { ...data, plans: { ...data.plans, [key]: value } },
      change: { kind: 'plan', key, value },
    };
  }

  let found = Object.entries(data.links).find(([key, link]) => sourceOf(link, key) === parsed.sourceId);
  if (!found) {
    // A DPS that was never linked: its tracking settings are created now, the first time something is skipped.
    const inv = investments.find(
      (i) => isDpsInvestment(i) && implicitDpsLink(i).sourceId === parsed.sourceId,
    );
    if (!inv) return { data, change: null };
    found = [linkKey(inv), implicitDpsLink(inv)];
  }
  const [key, link] = found;
  const value = { ...link, sourceId: parsed.sourceId, suppressed: toggle(link.suppressed, txId, on) };
  return { data: { ...data, links: { ...data.links, [key]: value } }, change: { kind: 'link', key, value } };
}
