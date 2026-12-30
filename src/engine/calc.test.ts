import { describe, it, expect } from 'vitest';
import {
  consolidateHoldings,
  computeSectorWeights,
  computeConcentrationFlags,
  computeAccountWeights,
  buildSnapshot,
  resolvePrice,
} from './calc';
import type { Holding, Quote } from '../types';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const noQuotes: Record<string, Quote> = {};

function holding(overrides: Partial<Holding> & { ticker: string }): Holding {
  return {
    id: overrides.ticker,
    shares: 10,
    account: 'Taxable',
    assetType: 'stock',
    lastPrice: 100,
    ...overrides,
  };
}

// ── resolvePrice ──────────────────────────────────────────────────────────────

describe('resolvePrice', () => {
  it('prefers live quote over lastPrice', () => {
    const h = holding({ ticker: 'AAPL', lastPrice: 100 });
    const quotes: Record<string, Quote> = {
      AAPL: { ticker: 'AAPL', price: 200, changePct: 1, asOf: Date.now() },
    };
    expect(resolvePrice(h, quotes)).toBe(200);
  });

  it('falls back to lastPrice when no quote', () => {
    const h = holding({ ticker: 'AAPL', lastPrice: 150 });
    expect(resolvePrice(h, noQuotes)).toBe(150);
  });

  it('returns 0 when neither quote nor lastPrice', () => {
    const h = holding({ ticker: 'AAPL', lastPrice: undefined });
    expect(resolvePrice(h, noQuotes)).toBe(0);
  });
});

// ── consolidateHoldings ───────────────────────────────────────────────────────

describe('consolidateHoldings', () => {
  it('computes market value from shares × price', () => {
    const holdings = [holding({ ticker: 'AAPL', shares: 10, lastPrice: 200 })];
    const [pos] = consolidateHoldings(holdings, noQuotes);
    expect(pos.marketValue).toBe(2000);
  });

  it('computes weight as % of total', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200 }), // 2000
      holding({ ticker: 'MSFT', shares: 10, lastPrice: 300 }), // 3000
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    const aapl = positions.find(p => p.ticker === 'AAPL')!;
    const msft = positions.find(p => p.ticker === 'MSFT')!;
    expect(aapl.weightPct).toBeCloseTo(40, 1);
    expect(msft.weightPct).toBeCloseTo(60, 1);
  });

  it('merges same ticker from different accounts', () => {
    const holdings = [
      holding({ id: '1', ticker: 'MU', shares: 100, lastPrice: 80, account: 'Taxable' }),
      holding({ id: '2', ticker: 'MU', shares: 50,  lastPrice: 80, account: 'Roth' }),
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    expect(positions).toHaveLength(1);
    expect(positions[0].ticker).toBe('MU');
    expect(positions[0].shares).toBe(150);
    expect(positions[0].marketValue).toBe(12000);
    expect(positions[0].accounts).toHaveLength(2);
  });

  it('computes totalGainLoss when costBasis is provided', () => {
    // bought at 50, now at 100 → 100% gain
    const holdings = [holding({ ticker: 'NVDA', shares: 10, lastPrice: 100, costBasis: 50 })];
    const [pos] = consolidateHoldings(holdings, noQuotes);
    expect(pos.totalCost).toBe(500);
    expect(pos.totalGainLoss).toBe(500);
    expect(pos.gainLossPct).toBeCloseTo(100, 1);
  });

  it('omits gainLoss when costBasis is missing', () => {
    const holdings = [holding({ ticker: 'VOO', shares: 5, lastPrice: 400, costBasis: undefined })];
    const [pos] = consolidateHoldings(holdings, noQuotes);
    expect(pos.totalCost).toBeUndefined();
    expect(pos.totalGainLoss).toBeUndefined();
  });

  it('sorts positions by marketValue descending', () => {
    const holdings = [
      holding({ ticker: 'SMALL', shares: 1,  lastPrice: 10  }), // 10
      holding({ ticker: 'BIG',   shares: 10, lastPrice: 500 }), // 5000
      holding({ ticker: 'MID',   shares: 5,  lastPrice: 100 }), // 500
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    expect(positions[0].ticker).toBe('BIG');
    expect(positions[1].ticker).toBe('MID');
    expect(positions[2].ticker).toBe('SMALL');
  });

  it('handles zero-price positions (no lastPrice, no quote)', () => {
    const holdings = [holding({ ticker: 'UNK', shares: 100, lastPrice: undefined })];
    const [pos] = consolidateHoldings(holdings, noQuotes);
    expect(pos.marketValue).toBe(0);
    expect(pos.weightPct).toBe(0);
  });

  it('prefers live quote price over lastPrice', () => {
    const holdings = [holding({ ticker: 'TSLA', shares: 10, lastPrice: 100 })];
    const quotes: Record<string, Quote> = {
      TSLA: { ticker: 'TSLA', price: 300, changePct: 5, asOf: Date.now() },
    };
    const [pos] = consolidateHoldings(holdings, quotes);
    expect(pos.marketValue).toBe(3000);
  });
});

// ── computeSectorWeights ──────────────────────────────────────────────────────

describe('computeSectorWeights', () => {
  it('groups tickers by sector', () => {
    const holdings = [
      holding({ ticker: 'NVDA', shares: 10, lastPrice: 100 }), // Tech/Semis → 1000
      holding({ ticker: 'MU',   shares: 10, lastPrice: 100 }), // Tech/Semis → 1000
      holding({ ticker: 'LLY',  shares: 10, lastPrice: 100 }), // Healthcare → 1000
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    const sectors = computeSectorWeights(positions);

    const tech = sectors.find(s => s.sector === 'Tech / Semis')!;
    const health = sectors.find(s => s.sector === 'Healthcare')!;
    expect(tech.weightPct).toBeCloseTo(66.67, 1);
    expect(health.weightPct).toBeCloseTo(33.33, 1);
  });

  it('sorts by weightPct descending', () => {
    const holdings = [
      holding({ ticker: 'LLY',  shares: 1,  lastPrice: 100 }), // Healthcare → 100
      holding({ ticker: 'NVDA', shares: 10, lastPrice: 100 }), // Tech/Semis → 1000
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    const sectors = computeSectorWeights(positions);
    expect(sectors[0].weightPct).toBeGreaterThan(sectors[1].weightPct);
  });
});

// ── computeConcentrationFlags ─────────────────────────────────────────────────

describe('computeConcentrationFlags', () => {
  it('flags a sector over 40%', () => {
    const sectors = [{ sector: 'Tech / Semis', weightPct: 62 }];
    const flags = computeConcentrationFlags([], sectors);
    expect(flags.some(f => f.includes('Tech / Semis'))).toBe(true);
    expect(flags.some(f => f.includes('62.0%'))).toBe(true);
  });

  it('does not flag a sector under 40%', () => {
    const sectors = [{ sector: 'Healthcare', weightPct: 25 }];
    const flags = computeConcentrationFlags([], sectors);
    expect(flags).toHaveLength(0);
  });

  it('flags a single stock position over 20%', () => {
    const positions = consolidateHoldings(
      [
        holding({ ticker: 'NVDA', shares: 50, lastPrice: 500, assetType: 'stock' }), // 25000 = 50%
        holding({ ticker: 'MSFT', shares: 10, lastPrice: 250, assetType: 'stock' }), // 2500
      ],
      noQuotes,
    );
    const flags = computeConcentrationFlags(positions, []);
    expect(flags.some(f => f.includes('NVDA'))).toBe(true);
  });

  it('does not flag a large ETF position', () => {
    const positions = consolidateHoldings(
      [
        holding({ ticker: 'VOO',  shares: 50, lastPrice: 500, assetType: 'etf' }),   // 25000 = 50%
        holding({ ticker: 'NVDA', shares: 10, lastPrice: 250, assetType: 'stock' }), // 2500
      ],
      noQuotes,
    );
    const flags = computeConcentrationFlags(positions, []);
    expect(flags.every(f => !f.includes('VOO'))).toBe(true);
  });
});

// ── buildSnapshot ─────────────────────────────────────────────────────────────

describe('buildSnapshot', () => {
  it('returns a zero snapshot for empty holdings', () => {
    const snap = buildSnapshot([], noQuotes);
    expect(snap.totalValue).toBe(0);
    expect(snap.positions).toHaveLength(0);
    expect(snap.dayPnL).toBeNull();
  });

  it('computes totalValue as sum of all market values', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200 }), // 2000
      holding({ ticker: 'MSFT', shares: 5,  lastPrice: 400 }), // 2000
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.totalValue).toBe(4000);
  });

  it('computes totalPnL when all holdings have costBasis', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200, costBasis: 100 }), // gain 1000
      holding({ ticker: 'MSFT', shares: 5,  lastPrice: 400, costBasis: 200 }), // gain 1000
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.totalPnL).toBe(2000);       // (4000 value) - (2000 cost) = 2000
    expect(snap.totalPnLPct).toBeCloseTo(100, 1);
  });

  it('leaves totalPnL null when some holdings lack costBasis', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200, costBasis: 100 }),
      holding({ ticker: 'MSFT', shares: 5,  lastPrice: 400, costBasis: undefined }),
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.totalPnL).toBeNull();
  });

  it('computes dayPnL when all quotes present', () => {
    const holdings = [holding({ ticker: 'AAPL', shares: 10, lastPrice: 100 })];
    const quotes: Record<string, Quote> = {
      AAPL: { ticker: 'AAPL', price: 110, changePct: 10, asOf: Date.now() },
    };
    const snap = buildSnapshot(holdings, quotes);
    expect(snap.dayPnL).not.toBeNull();
    expect(snap.dayPnL!).toBeCloseTo(100, 0); // 10% of 1100 ≈ 100
  });

  it('leaves dayPnL null when quotes are missing', () => {
    const holdings = [holding({ ticker: 'AAPL', shares: 10, lastPrice: 100 })];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.dayPnL).toBeNull();
  });

  it('generates concentrationFlags for high-tech portfolio', () => {
    const holdings = [
      holding({ ticker: 'NVDA',  shares: 10, lastPrice: 100 }),
      holding({ ticker: 'MU',    shares: 10, lastPrice: 100 }),
      holding({ ticker: 'AMD',   shares: 10, lastPrice: 100 }),
      holding({ ticker: 'MSFT',  shares: 10, lastPrice: 100 }),
      holding({ ticker: 'GOOGL', shares: 2,  lastPrice: 100 }),
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    // All Tech → should flag
    expect(snap.concentrationFlags.length).toBeGreaterThan(0);
  });

  // Regression: cash positions (no quotes) must not block dayPnL from computing
  it('computes dayPnL when portfolio has cash + stocks and only stocks have quotes', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 100, assetType: 'stock' }),
      holding({ ticker: 'CASH', shares: 5000, lastPrice: 1, assetType: 'cash' }),
    ];
    const quotes: Record<string, Quote> = {
      AAPL: { ticker: 'AAPL', price: 110, changePct: 10, asOf: Date.now() },
      // CASH intentionally absent — must not block allQuoted
    };
    const snap = buildSnapshot(holdings, quotes);
    expect(snap.dayPnL).not.toBeNull();
    // 10 shares × $110, changePct 10% → prevValue = 1100/1.1 = 1000 → dayPnL = 100
    expect(snap.dayPnL!).toBeCloseTo(100, 0);
  });

  it('computes correct dayPnL for a loss day (negative changePct)', () => {
    const holdings = [holding({ ticker: 'AAPL', shares: 10, lastPrice: 95, assetType: 'stock' })];
    const quotes: Record<string, Quote> = {
      AAPL: { ticker: 'AAPL', price: 95, changePct: -5, asOf: Date.now() },
    };
    const snap = buildSnapshot(holdings, quotes);
    // prevValue = 950 / 0.95 = 1000; dayPnL = 950 - 1000 = -50
    expect(snap.dayPnL!).toBeCloseTo(-50, 0);
    expect(snap.dayPnL!).toBeLessThan(0);
  });

  it('computes investedMetrics excluding cash positions', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200, costBasis: 100, assetType: 'stock' }),
      holding({ ticker: 'CASH', shares: 5000, lastPrice: 1, assetType: 'cash' }),
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.investedCost).toBe(1000);          // 10 × $100 cost, not $6000
    expect(snap.investedPnL).toBe(1000);           // $2000 value − $1000 cost
    expect(snap.investedPnLPct).toBeCloseTo(100, 1);
    expect(snap.totalValue).toBe(7000);            // includes cash in total
  });

  it('leaves investedMetrics null when no non-cash position has cost data', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 10, lastPrice: 200, costBasis: undefined, assetType: 'stock' }),
    ];
    const snap = buildSnapshot(holdings, noQuotes);
    expect(snap.investedCost).toBeNull();
    expect(snap.investedPnL).toBeNull();
  });
});

// ── computeAccountWeights ─────────────────────────────────────────────────────

describe('computeAccountWeights', () => {
  it('computes value and weight per account', () => {
    const holdings = [
      holding({ id: '1', ticker: 'AAPL', shares: 10, lastPrice: 200, account: 'Taxable' }), // 2000
      holding({ id: '2', ticker: 'MU',   shares: 5,  lastPrice: 200, account: 'Roth' }),    // 1000
    ];
    const weights = computeAccountWeights(holdings, noQuotes);
    const taxable = weights.find(w => w.account === 'Taxable')!;
    const roth    = weights.find(w => w.account === 'Roth')!;
    expect(taxable.value).toBe(2000);
    expect(taxable.weightPct).toBeCloseTo(66.67, 1);
    expect(roth.value).toBe(1000);
    expect(roth.weightPct).toBeCloseTo(33.33, 1);
    // Weights should sum to 100
    const total = weights.reduce((s, w) => s + w.weightPct, 0);
    expect(total).toBeCloseTo(100, 1);
  });

  it('prefers live quote over lastPrice for account valuation', () => {
    const holdings = [holding({ ticker: 'AAPL', shares: 10, lastPrice: 100, account: 'Taxable' })];
    const quotes: Record<string, Quote> = {
      AAPL: { ticker: 'AAPL', price: 200, changePct: 0, asOf: Date.now() },
    };
    const weights = computeAccountWeights(holdings, quotes);
    expect(weights[0].value).toBe(2000); // uses quote price, not lastPrice
  });
});

// ── cross-account cost basis ──────────────────────────────────────────────────

describe('cross-account blended cost basis', () => {
  it('computes weighted-average costBasis across accounts', () => {
    // 10 shares at $100 avg (Taxable) + 10 shares at $200 avg (Roth) = $150 blended
    const holdings = [
      holding({ id: '1', ticker: 'MU', shares: 10, lastPrice: 250, costBasis: 100, account: 'Taxable' }),
      holding({ id: '2', ticker: 'MU', shares: 10, lastPrice: 250, costBasis: 200, account: 'Roth' }),
    ];
    const [pos] = consolidateHoldings(holdings, noQuotes);
    expect(pos.shares).toBe(20);
    expect(pos.totalCost).toBe(3000);     // 10×$100 + 10×$200
    expect(pos.costBasis).toBe(150);      // $3000 / 20 shares
    expect(pos.totalGainLoss).toBe(2000); // 20×$250 − $3000
  });
});

// ── cash in concentration ─────────────────────────────────────────────────────

describe('cash and concentration flags', () => {
  it('does not flag high cash allocation as concentration risk', () => {
    // 60% cash — valid portfolio choice, not a concentrated bet
    const holdings = [
      holding({ ticker: 'AAPL', shares: 4,    lastPrice: 100, assetType: 'stock' }),
      holding({ ticker: 'CASH', shares: 600,  lastPrice: 1,   assetType: 'cash' }),
    ];
    const positions = consolidateHoldings(holdings, noQuotes);
    const sectors   = computeSectorWeights(positions);
    const flags     = computeConcentrationFlags(positions, sectors);
    expect(flags.every(f => !f.toLowerCase().includes('cash'))).toBe(true);
  });

  it('cash position does not count toward single-position concentration threshold', () => {
    const holdings = [
      holding({ ticker: 'AAPL', shares: 1,    lastPrice: 100, assetType: 'stock' }),
      holding({ ticker: 'CASH', shares: 9000, lastPrice: 1,   assetType: 'cash' }),
    ];
    // CASH is 90% of portfolio but must not appear in flags
    const positions = consolidateHoldings(holdings, noQuotes);
    const flags     = computeConcentrationFlags(positions, []);
    expect(flags.every(f => !f.includes('CASH'))).toBe(true);
  });
});

describe('invested figures with a missing cost', () => {
  it('leaves that position out and counts it', () => {
    const snap = buildSnapshot([
      holding({ ticker: 'AAPL', costBasis: 80 }),
      holding({ ticker: 'MSFT' }),
      holding({ ticker: 'CASH', assetType: 'cash', lastPrice: 1 }),
    ], noQuotes);
    expect(snap).toMatchObject({ investedCost: 800, investedPnL: 200, investedPnLPct: 25, investedWithoutCost: 1 });
  });

  it('is blank only when no position has a cost', () => {
    const snap = buildSnapshot([holding({ ticker: 'MSFT' })], noQuotes);
    expect(snap).toMatchObject({ investedCost: null, investedPnL: null, investedWithoutCost: 1 });
  });
});

describe('row Today', () => {
  const quotes = { AAPL: { ticker: 'AAPL', price: 110, changePct: 10, asOf: 0 } };

  it('uses the live quote over the imported figure, and the summary is the rows added up', () => {
    const snap = buildSnapshot([holding({ ticker: 'AAPL', dayGainLoss: 999 }), holding({ ticker: 'MSFT', dayGainLoss: -5 })], quotes);
    const day = Object.fromEntries(snap.positions.map(p => [p.ticker, p.dayGainLoss]));
    expect(day).toEqual({ AAPL: 100, MSFT: -5 });
    expect(snap.dayPnL).toBe(95);
  });
});

describe('missing quotes and prices', () => {
  const lot = (ticker: string, lastPrice?: number) =>
    ({ id: ticker, ticker, shares: 2, costBasis: 50, lastPrice, account: 'A', assetType: 'stock' as const });
  const quotes = { AAPL: { ticker: 'AAPL', price: 100, changePct: 1, asOf: 0 } };

  it('shows no gain or loss for a holding with no price, and leaves it out of the invested figures', () => {
    const s = buildSnapshot([lot('AAPL'), lot('MSFT')], quotes);
    const msft = s.positions.find(p => p.ticker === 'MSFT')!;
    expect([msft.totalGainLoss, msft.gainLossPct]).toEqual([undefined, undefined]);
    expect([s.investedCost, s.investedPnL, s.totalPnL, s.investedWithoutCost, s.investedWithoutQuote]).toEqual([100, 100, null, 0, 1]);
  });

  it('counts the positions the day total leaves out', () => {
    expect(buildSnapshot([lot('AAPL'), lot('MSFT', 80)], quotes).dayWithoutQuote).toBe(1);
    expect(buildSnapshot([lot('AAPL')], quotes).dayWithoutQuote).toBe(0);
  });
});
