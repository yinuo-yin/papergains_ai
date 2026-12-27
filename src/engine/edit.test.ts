import { describe, it, expect } from 'vitest';
import { editPatch } from './edit';
import { parseAmount } from './number';
import { upsertHolding } from './trade';

describe('parseAmount', () => {
  it('reads plain and dollar amounts, keeping every decimal', () => {
    expect(['5', '0.000125', '$1,200.50', '.5'].map(parseAmount)).toEqual([5, 0.000125, 1200.5, 0.5]);
  });

  it('refuses a minus sign or other text rather than dropping it', () => {
    expect(['-5', '5-', 'abc', '1e3', '', '.'].map(parseAmount)).toEqual([null, null, null, null, null, null]);
  });
});

describe('editPatch', () => {
  it('refuses negative or unreadable numbers', () => {
    expect(editPatch('-3', '', '')).toBe('badShares');
    expect(editPatch('0', '', '')).toBe('zeroShares');
    expect(editPatch('3', '-1', '')).toBe('badCost');
    expect(editPatch('3', '', '-1')).toBe('badPrice');
  });

  it('removes the average cost when its box is emptied, and keeps the price when that one is', () => {
    const held = [{ id: '1', ticker: 'AAA', account: 'A', shares: 1, costBasis: 10, lastPrice: 12, assetType: 'stock' as const }];
    const patch = editPatch('2', ' ', '');
    if (typeof patch === 'string') throw new Error(patch);
    const [next] = upsertHolding(held, 'AAA', 'A', patch, 'x');
    expect(next).toMatchObject({ shares: 2, lastPrice: 12 });
    expect(next.costBasis).toBeUndefined();
  });
});
