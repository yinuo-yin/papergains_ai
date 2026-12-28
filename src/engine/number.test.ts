import { describe, it, expect } from 'vitest';
import { readAmount } from './number';
import { tradeShares } from './playground';
import { pickAmount, toNumber } from './typedTrades';
import { toHolding, checkDrafts } from './screenshot';

describe('a misplaced comma', () => {
  it('is refused in the playground boxes', () => {
    expect(readAmount('1200,50')).toBeNaN();
    expect(readAmount('$1,200.50')).toBe(1200.5);
    expect(tradeShares({ side: 'buy', unit: 'usd', amount: readAmount('1200,50'), price: 10, held: 0, cash: 1e9 })).toEqual({ error: 'amount' });
  });

  it('is refused in the review boxes, where empty still means none', () => {
    expect(toNumber('1200,50')).toBeNaN();
    expect(toNumber(' ')).toBe(0);
    expect(checkDrafts([{ id: 0, ticker: 'AAPL', shares: '1200,50', cost: '' }])[0]).not.toBeNull();
    expect(toHolding({ id: 0, ticker: 'AAPL', shares: '1,200', cost: '' }).shares).toBe(1200);
  });

  it('is left as typed when called a total', () => {
    const row = { id: 0, side: 'buy' as const, ticker: 'AAPL', shares: '10', price: '1200,50', askPrice: true, account: 'A', date: '2026-01-02' };
    expect(pickAmount(row, 'total').price).toBe('1200,50');
  });
});
