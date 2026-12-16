import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { sampleDerived } from './fixture';

const mockAdd = jest.fn(async (_tx?: unknown) => undefined);
jest.mock('../src/state/derived', () => ({
  useDerived: () => ({ d: require('./fixture').sampleDerived(), isLoading: false, isFetching: false }),
}));
jest.mock('../src/state/data', () => ({
  useTxActions: () => ({
    add: mockAdd,
    remove: jest.fn(),
    update: jest.fn(),
    sync: jest.fn(),
    rememberDeleted: jest.fn(),
  }),
  useRepo: () => null,
}));
jest.mock('../src/state/session', () => ({
  useSession: (sel: (s: unknown) => unknown) =>
    sel({ profiles: [{ id: 'p1', name: 'Niloy' }], activeProfileId: 'p1' }),
}));
jest.mock('../src/services/reportExport', () => ({ sharePdf: jest.fn(), printReport: jest.fn() }));
jest.mock('../src/services/xlsxExport', () => ({ shareXlsx: jest.fn() }));

import QuickEntry from '../app/quick';
import Tax from '../app/tax';
import Zakat from '../app/zakat';
import Forecast from '../app/forecast';
import { usePrefs } from '../src/state/prefs';

describe('Quick entry', () => {
  beforeEach(() => {
    mockAdd.mockClear();
  });

  it('turns a sentence into transactions and saves them', async () => {
    await render(<QuickEntry />);
    await fireEvent.changeText(
      screen.getByLabelText('Describe your transactions'),
      'tea 20, lunch 250 bKash',
    );
    expect(screen.getByText('2 entries found')).toBeTruthy();
    expect(screen.getByText('Lunch')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save 2 transactions'));
    await waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(2));
    expect(mockAdd).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: 250, payment: 'bKash', category: 'Food & Dining', type: 'Expense' }),
    );
  });

  it('understands Bangla and warns when there is no amount', async () => {
    await render(<QuickEntry />);
    await fireEvent.changeText(screen.getByLabelText('Describe your transactions'), 'রিকশা ৫০ ক্যাশ');
    expect(screen.getByText('1 entry found')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Describe your transactions'), 'just words');
    expect(screen.getByText(/No amount found/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState?.disabled).toBe(true);
  });
});

describe('Forecast screen', () => {
  it('shows the forecast, the lowest point and ideas', async () => {
    await render(<Forecast />);
    expect(screen.getByText('Cash forecast')).toBeTruthy();
    expect(screen.getByText('Ideas for your money')).toBeTruthy();
    expect(screen.getByText('Coming up')).toBeTruthy();
    expect(screen.getByText(/safety buffer/)).toBeTruthy();
  });

  it('warns when cash will run out', async () => {
    await act(async () => usePrefs.getState().set({ forecastBuffer: 10_000_000 })); // an unreachable buffer forces the warning
    await render(<Forecast />);
    expect(screen.getByText(/Cash may run low on/)).toBeTruthy();
    await act(async () => usePrefs.getState().set({ forecastBuffer: 0 }));
  });
});

describe('Optional features', () => {
  it('Tax estimate renders the income year, the result and both exports', async () => {
    await render(<Tax />);
    expect(screen.getByText('Income tax estimate')).toBeTruthy();
    expect(screen.getByText(/Assessment year/)).toBeTruthy();
    expect(screen.getByText('PDF report')).toBeTruthy();
    expect(screen.getByText('Excel')).toBeTruthy();
    expect(screen.getByText(/This is an estimate, not a tax return/)).toBeTruthy();
  });

  it('Zakat asks for a price first, then shows what is due', async () => {
    await render(<Zakat />);
    expect(screen.getByText(/Enter today's silver or gold price/)).toBeTruthy();
    await act(async () => usePrefs.getState().set({ silverPrice: 100 }));
    await render(<Zakat />);
    expect(screen.getAllByText(/Zakat due|Below the nisab/).length).toBeGreaterThan(0);
    await act(async () => usePrefs.getState().set({ silverPrice: 0 }));
  });
});

it('a DPS that asks first shows its instalments as due, and plain ones do not', () => {
  const { buildDerived } = require('../src/state/buildDerived');
  const { sampleData, TODAY } = require('./fixture');
  const data = sampleData();
  const link = {
    bank: 'City Bank',
    renew: 'None',
    recordPayments: true,
    returnPrincipal: true,
    autoFrom: '2026-10-05',
    sourceId: 'D1',
  };
  const opts = { today: TODAY, ym: TODAY.slice(0, 7), safeExclude: [], defaultAccount: 'City Bank' };
  const key = 'city dps|2026-10-05';
  const asking = buildDerived({ ...data, links: { [key]: { ...link, confirmInstalments: true } } }, opts);
  expect(
    asking.schedule.dues
      .filter((x: { kind: string }) => x.kind === 'dps')
      .map((x: { date: string }) => x.date),
  ).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
  expect(asking.alerts.duePayments).toBeGreaterThanOrEqual(3);
  const auto = buildDerived({ ...data, links: { [key]: link } }, opts);
  expect(auto.schedule.dues.filter((x: { kind: string }) => x.kind === 'dps')).toHaveLength(0);
});

it('sample data builds (guards the fixture itself)', () => {
  expect(sampleDerived().txs.length).toBeGreaterThan(40);
});
