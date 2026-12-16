import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { NumberField } from '../src/ui/fields';

/** The amount field understands sums: typing 100+120 stores 220. */
function Harness({ onValue }: { onValue: (n: number) => void }) {
  const [v, setV] = React.useState(0);
  return (
    <NumberField
      opsBar
      label="Amount"
      value={v}
      onChange={(n) => {
        setV(n);
        onValue(n);
      }}
    />
  );
}

describe('NumberField', () => {
  it('stores the result of a sum and shows it', async () => {
    const seen: number[] = [];
    await render(<Harness onValue={(n) => seen.push(n)} />);
    const input = screen.getByPlaceholderText('0');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '100+120');
    expect(seen.at(-1)).toBe(220);
    expect(screen.getByText(/= .*220/)).toBeTruthy();
  });

  it('ignores a trailing operator while typing', async () => {
    const seen: number[] = [];
    await render(<Harness onValue={(n) => seen.push(n)} />);
    await fireEvent.changeText(screen.getByPlaceholderText('0'), '50*');
    expect(seen.at(-1)).toBe(50);
  });

  it('allows negative numbers', async () => {
    const seen: number[] = [];
    await render(<Harness onValue={(n) => seen.push(n)} />);
    await fireEvent.changeText(screen.getByPlaceholderText('0'), '-500');
    expect(seen.at(-1)).toBe(-500);
  });

  it('shows the + - x / buttons while the field is focused', async () => {
    await render(<Harness onValue={() => undefined} />);
    await fireEvent(screen.getByPlaceholderText('0'), 'focus');
    expect(screen.getByLabelText('Insert +')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Insert +'));
  });
});
