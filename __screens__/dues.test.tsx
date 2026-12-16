import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { DueRow } from '../src/features/DuesCard';
import type { DueItem } from '../src/domain/schedules';

const item = (o: Partial<DueItem> = {}): DueItem => ({
  id: 'auto:rec:S1:2026-12-10',
  kind: 'bill',
  sourceId: 'S1',
  planKey: 'bill:salary',
  name: 'Salary',
  date: '2026-12-10',
  amount: 85000,
  verb: 'Receive',
  askAmount: true,
  tx: {
    id: 'auto:rec:S1:2026-12-10',
    date: '2026-12-10',
    type: 'Income',
    account: 'City Bank',
    toAccount: '',
    category: 'Salary',
    amount: 85000,
    payment: '',
    note: 'Salary',
  },
  ...o,
});

describe('Due payment row', () => {
  it('asks for the real amount and date before recording income', async () => {
    const onPay = jest.fn();
    await render(<DueRow item={item()} today="2026-12-15" busy={false} onPay={onPay} onSkip={jest.fn()} />);
    expect(screen.getByText(/Due 5d ago|Due 5d/)).toBeTruthy(); // still due on the 15th
    await fireEvent.press(screen.getByText('Received'));
    expect(screen.getByText('How much did you receive?')).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('0'), '83500');
    await fireEvent.press(screen.getByText('Confirm'));
    expect(onPay).toHaveBeenCalledWith(expect.objectContaining({ amount: 83500 }));
  });

  it('records a fixed bill with one tap and no question', async () => {
    const onPay = jest.fn();
    await render(
      <DueRow
        item={item({ name: 'Rent', verb: 'Pay', askAmount: false, amount: 15000 })}
        today="2026-12-10"
        busy={false}
        onPay={onPay}
        onSkip={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByText('Paid'));
    expect(onPay).toHaveBeenCalledWith();
    expect(screen.queryByText('How much did you pay?')).toBeNull();
  });

  it('Skip does not record anything', async () => {
    const onSkip = jest.fn();
    const onPay = jest.fn();
    await render(<DueRow item={item()} today="2026-12-12" busy={false} onPay={onPay} onSkip={onSkip} />);
    await fireEvent.press(screen.getByText('Skip'));
    expect(onSkip).toHaveBeenCalled();
    expect(onPay).not.toHaveBeenCalled();
  });
});
