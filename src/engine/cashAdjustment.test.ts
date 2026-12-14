/**
 * Tests for the CASH auto-adjustment logic that lives inside
 * addSharesToHolding in usePortfolio. We extract the pure transformation
 * here so it can be tested without a React environment.
 */
import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';

// Pure function extracted from usePortfolio.addSharesToHolding
function applyTrade(
  holdings: Holding[],
  ticker: string,
  account: string,
  deltaShares: number,
  pricePerShare: number,
): Holding[] {
  const t = ticker.toUpperCase();
  const CASH_TICKERS = ['CASH', 'SPAXX', 'FCASH', 'CORE'];
  let next = [...holdings];

  const idx = next.findIndex(h => h.ticker.toUpperCase() === t && h.account === account);

  if (idx === -1) {
    if (deltaShares <= 0) return next;
    const isCash = CASH_TICKERS.includes(t);
    next = [...next, {
      id: `test-${t}`,
      ticker: t,
      shares: deltaShares,
      costBasis: pricePerShare || undefined,
      lastPrice: isCash ? 1 : (pricePerShare || 0),
      account,
      assetType: isCash ? ('cash' as const) : ('stock' as const),
    }];
  } else {
    const h = next[idx];
    const newShares = h.shares + deltaShares;
    if (newShares <= 0) {
      next = next.filter((_, i) => i !== idx);
    } else {
      const newCostBasis = deltaShares > 0
        ? ((h.costBasis ?? 0) * h.shares + pricePerShare * deltaShares) / newShares
        : h.costBasis;
      next = next.map((item, i) => i !== idx ? item : {
        ...item, shares: newShares, costBasis: newCostBasis,
        lastPrice: pricePerShare || item.lastPrice,
      });
    }
  }

  // Cash auto-adjustment
  if (pricePerShare > 0 && deltaShares !== 0 && !CASH_TICKERS.includes(t)) {
    const cashChange = -(deltaShares * pricePerShare);
    const cashIdx = next.findIndex(h => h.assetType === 'cash' && h.account === account);
    if (cashIdx !== -1) {
      const newCashShares = next[cashIdx].shares + cashChange;
      if (newCashShares >= 0) {
        next = next.map((h, i) => i !== cashIdx ? h : { ...h, shares: newCashShares });
      }
    }
  }

  return next;
}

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
