/** Tests for the CASH auto-adjustment inside applyTrade (used by usePortfolio.addSharesToHolding). */
import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { applyTrade as trade, cashChangeForTrade } from './trade';

const applyTrade = (h: Holding[], ticker: string, account: string, delta: number, price: number) =>
  trade(h, ticker, account, delta, price, `test-${ticker.toUpperCase()}`);

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeHolding(overrides: Partial<Holding> & { ticker: string; account: string }): Holding {
  return {
    id: overrides.ticker,
    shares: 10,
    assetType: 'stock',
    lastPrice: 100,
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('addSharesToHolding — CASH auto-adjustment', () => {

  it('buying shares reduces cash in same account by cost', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 180 }),
      makeHolding({ ticker: 'CASH', account: 'Roth', shares: 50000, lastPrice: 1, assetType: 'cash' }),
    ];
    const result = applyTrade(holdings, 'NVDA', 'Roth', 5, 180);
    const cash = result.find(h => h.ticker === 'CASH')!;
    expect(cash.shares).toBe(50000 - 5 * 180); // 49100
  });

  it('selling shares increases cash in same account by proceeds', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 180 }),
      makeHolding({ ticker: 'CASH', account: 'Roth', shares: 5000, lastPrice: 1, assetType: 'cash' }),
    ];
    const result = applyTrade(holdings, 'NVDA', 'Roth', -3, 180);
    const cash = result.find(h => h.ticker === 'CASH')!;
    expect(cash.shares).toBe(5000 + 3 * 180); // 5540
  });

  it('does not adjust cash in a different account', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 180 }),
      makeHolding({ ticker: 'CASH', account: 'Taxable', shares: 50000, lastPrice: 1, assetType: 'cash' }),
    ];
    const result = applyTrade(holdings, 'NVDA', 'Roth', 5, 180);
    const cash = result.find(h => h.ticker === 'CASH' && h.account === 'Taxable')!;
    expect(cash.shares).toBe(50000); // untouched
  });

  it('does not adjust cash when no price is provided', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 0 }),
      makeHolding({ ticker: 'CASH', account: 'Roth', shares: 50000, lastPrice: 1, assetType: 'cash' }),
    ];
    const result = applyTrade(holdings, 'NVDA', 'Roth', 5, 0);
    const cash = result.find(h => h.ticker === 'CASH')!;
    expect(cash.shares).toBe(50000); // untouched — no price entered
  });

  it('does not reduce cash below zero (no overdraft)', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 180 }),
      makeHolding({ ticker: 'CASH', account: 'Roth', shares: 100, lastPrice: 1, assetType: 'cash' }),
    ];
    // Trying to buy $900 worth but only $100 cash — skip cash adjustment
    const result = applyTrade(holdings, 'NVDA', 'Roth', 5, 180);
    const nvda  = result.find(h => h.ticker === 'NVDA')!;
    const cash  = result.find(h => h.ticker === 'CASH')!;
    expect(nvda.shares).toBe(15);    // trade still goes through
    expect(cash.shares).toBe(100);   // cash unchanged — would've gone negative
  });

  it('does not modify cash when there is no cash holding', () => {
    const holdings = [
      makeHolding({ ticker: 'NVDA', account: 'Roth', shares: 10, lastPrice: 180 }),
    ];
    const result = applyTrade(holdings, 'NVDA', 'Roth', 5, 180);
    expect(result).toHaveLength(1); // only NVDA, no cash created
    expect(result[0].shares).toBe(15);
  });

  it('does not adjust cash when the trade is for a cash-type ticker itself', () => {
    const holdings = [
      makeHolding({ ticker: 'CASH', account: 'Roth', shares: 50000, lastPrice: 1, assetType: 'cash' }),
    ];
    // Adding more CASH directly should not create a self-referential loop
    const result = applyTrade(holdings, 'CASH', 'Roth', 5000, 1);
    expect(result.find(h => h.ticker === 'CASH')!.shares).toBe(55000);
  });

  it('stock is added correctly alongside cash adjustment', () => {
    const holdings = [
      makeHolding({ ticker: 'CASH', account: 'Taxable', shares: 10000, lastPrice: 1, assetType: 'cash' }),
    ];
    // New AAPL position: buy 10 @ $200
    const result = applyTrade(holdings, 'AAPL', 'Taxable', 10, 200);
    const aapl = result.find(h => h.ticker === 'AAPL')!;
    const cash = result.find(h => h.ticker === 'CASH')!;
    expect(aapl.shares).toBe(10);
    expect(aapl.costBasis).toBe(200);
    expect(cash.shares).toBe(10000 - 10 * 200); // 8000
  });
});

describe('cashChangeForTrade', () => {
  const holdings: Holding[] = [
    { id: 'a', ticker: 'AAPL', account: 'Taxable', shares: 10, lastPrice: 100, assetType: 'stock' },
    { id: 'c', ticker: 'CASH', account: 'Taxable', shares: 500, lastPrice: 1, assetType: 'cash' },
  ];

  it('is negative for a buy and positive for a sell', () => {
    expect(cashChangeForTrade(holdings, 'AAPL', 'Taxable', 2, 100)).toBe(-200);
    expect(cashChangeForTrade(holdings, 'AAPL', 'Taxable', -2, 100)).toBe(200);
  });

  it('is 0 without a price or when cash would go negative', () => {
    expect(cashChangeForTrade(holdings, 'AAPL', 'Taxable', 2, 0)).toBe(0);
    expect(cashChangeForTrade(holdings, 'AAPL', 'Taxable', 10, 100)).toBe(0);
  });
});
