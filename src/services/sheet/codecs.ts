import { Cell } from '../google/errors';
import { isoToSerial, serialToIso } from '@/lib/dates';
import {
  AccountDef,
  CategoryDef,
  Goal,
  Investment,
  KeywordRule,
  Loan,
  PaymentMethod,
  RecurringItem,
  Transaction,
} from '@/types';
import { Codec } from './slotTable';

const str = (v: Cell | undefined): string => (v === null || v === undefined ? '' : String(v));
const num = (v: Cell | undefined): number =>
  typeof v === 'number' ? v : v === '' || v == null ? 0 : Number(v) || 0;
const dateOut = (v: Cell | undefined): string =>
  typeof v === 'number'
    ? serialToIso(v)
    : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)
      ? v.slice(0, 10)
      : '';
const dateIn = (iso: string): Cell => (iso ? isoToSerial(iso) : '');
const blank = (v: Cell | undefined) => v === '' || v === undefined || v === null;

export const txCodec: Codec<Transaction> = {
  // read span A..L (12 cols): A date, B type, C account, D to, E category, F amount, G payment, H note, I final, J month, K check, L id
  decode: (v, row) =>
    blank(v[0]) && blank(v[5])
      ? null
      : {
          row,
          id: str(v[11]),
          date: dateOut(v[0]),
          type: (str(v[1]) || 'Expense') as Transaction['type'],
          account: str(v[2]),
          toAccount: str(v[3]),
          category: str(v[4]),
          amount: num(v[5]),
          payment: str(v[6]),
          note: str(v[7]),
          finalCategory: str(v[8]),
          check: str(v[10]),
        },
  encode: (t) => [
    dateIn(t.date),
    t.type,
    t.account,
    t.toAccount,
    t.category,
    t.amount,
    t.payment,
    t.note,
    '',
    '',
    '',
    t.id,
  ],
};

export const categoryCodec: Codec<CategoryDef> = {
  decode: (v, row) =>
    blank(v[0])
      ? null
      : { row, name: str(v[0]), type: str(v[1]) === 'Income' ? 'Income' : 'Expense', budget: num(v[2]) },
  encode: (c) => [c.name, c.type, c.budget],
};
export const accountCodec: Codec<AccountDef> = {
  decode: (v, row) =>
    blank(v[0])
      ? null
      : { row, name: str(v[0]), type: (str(v[1]) || 'Cash') as AccountDef['type'], opening: num(v[2]) },
  encode: (a) => [a.name, a.type, a.opening],
};
export const paymentCodec: Codec<PaymentMethod> = {
  decode: (v, row) => (blank(v[0]) ? null : { row, name: str(v[0]) }),
  encode: (p) => [p.name],
};
export const keywordCodec: Codec<KeywordRule> = {
  decode: (v, row) => (blank(v[0]) ? null : { row, keyword: str(v[0]), category: str(v[1]) }),
  encode: (k) => [k.keyword, k.category],
};
export const investmentCodec: Codec<Investment> = {
  decode: (v, row) =>
    blank(v[0]) && blank(v[5])
      ? null
      : {
          row,
          type: (str(v[0]) || 'Other') as Investment['type'],
          name: str(v[1]),
          amount: num(v[2]),
          tenureMonths: num(v[3]),
          rate: num(v[4]),
          start: dateOut(v[5]),
          method: (str(v[6]) || 'Simple') as Investment['method'],
          status: str(v[7]) === 'Closed' ? 'Closed' : 'Active',
          taxRate: num(v[8]),
        },
  encode: (i) => [
    i.type,
    i.name,
    i.amount,
    i.tenureMonths,
    i.rate,
    dateIn(i.start),
    i.method,
    i.status,
    i.taxRate,
  ],
};
export const goalCodec: Codec<Goal> = {
  decode: (v, row) =>
    blank(v[0])
      ? null
      : {
          row,
          name: str(v[0]),
          target: num(v[1]),
          saved: num(v[2]),
          targetDate: dateOut(v[3]),
          monthlyPlan: num(v[4]),
        },
  encode: (g) => [g.name, g.target, g.saved, dateIn(g.targetDate), g.monthlyPlan],
};
export const loanCodec: Codec<Loan> = {
  decode: (v, row) =>
    blank(v[0])
      ? null
      : {
          row,
          name: str(v[0]),
          lender: str(v[1]),
          principal: num(v[2]),
          rate: num(v[3]),
          tenureMonths: num(v[4]),
          start: dateOut(v[5]),
        },
  encode: (l) => [l.name, l.lender, l.principal, l.rate, l.tenureMonths, dateIn(l.start)],
};
export const recurringCodec: Codec<RecurringItem> = {
  decode: (v, row) =>
    blank(v[0])
      ? null
      : {
          row,
          name: str(v[0]),
          type: (str(v[1]) || 'Expense') as RecurringItem['type'],
          amount: num(v[2]),
          frequency: (str(v[3]) || 'Monthly') as RecurringItem['frequency'],
          cycleDate: dateOut(v[4]),
          account: str(v[5]),
          category: str(v[6]),
        },
  encode: (r) => [r.name, r.type, r.amount, r.frequency, dateIn(r.cycleDate), r.account, r.category],
};
