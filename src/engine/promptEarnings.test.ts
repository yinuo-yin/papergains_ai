import { describe, it, expect } from 'vitest';
import { buildEarningsSection, buildPrompt } from './prompt';
import { emptyTickerEarnings, parseEpsHistory } from './earnings';
import type { PortfolioSnapshot, TickerEarnings } from '../types';

const snapshot = {
  asOf: '2026-12-09',
  totalValue: 1000, dayPnL: null, dayPnLPct: null, totalPnL: null, totalPnLPct: null,
  investedCost: null, investedPnL: null, investedPnLPct: null, investedWithoutCost: 0, investedWithoutQuote: 0, dayWithoutQuote: 0,
  positions: [
    { ticker: 'AAPL', shares: 1, lastPrice: 1, marketValue: 600, weightPct: 60, assetType: 'stock', accounts: [] },
    { ticker: 'MSFT', shares: 1, lastPrice: 1, marketValue: 400, weightPct: 40, assetType: 'stock', accounts: [] },
  ],
  sectorWeights: [], concentrationFlags: [], accounts: [],
} as PortfolioSnapshot;

const aapl: TickerEarnings = {
  ...emptyTickerEarnings('AAPL'),
  next: { date: '2027-01-28', hour: 'amc', year: 2026, quarter: 4, epsEstimate: 2.4, epsActual: null, revenueEstimate: 1.3e11, revenueActual: null },
  history: parseEpsHistory([
    { actual: 1.1, estimate: 1.0, period: '2026-06-30', year: 2026, quarter: 3 },
    { actual: 0.9, estimate: 1.0, period: '2026-09-30', year: 2026, quarter: 4 },
  ]),
  analyst: [{ period: '2026-12-01', strongBuy: 10, buy: 10, hold: 0, sell: 0, strongSell: 0 }],
};

describe('buildEarningsSection', () => {
  it('adds watched tickers, labelled, only when asked', () => {
    const earnings = { TSLA: { ...aapl, ticker: 'TSLA' } };
    expect(buildEarningsSection(snapshot, earnings)).toBeNull();
    expect(buildEarningsSection(snapshot, earnings, ['TSLA'])).toContain('TSLA (watching): next report');
  });

  it('returns null with no data for held tickers', () => {
    expect(buildEarningsSection(snapshot, {})).toBeNull();
    expect(buildEarningsSection(snapshot, { TSLA: emptyTickerEarnings('TSLA') })).toBeNull();
  });

  it('includes computed days, consensus, surprises and ratings', () => {
    const out = buildEarningsSection(snapshot, { AAPL: aapl, MSFT: emptyTickerEarnings('MSFT') })!;
    expect(out).toContain('AAPL: next report 2027-01-28 (after close, in 50 days)');
    expect(out).toContain('consensus EPS $2.40, revenue $130.00B');
    expect(out).toContain('last 2 quarters: 1 beats, 1 misses');
    expect(out).toContain('Q3 2026 +10.0%, Q4 2026 -10.0%');
    expect(out).toContain('→ Buy (1.50 on 1–5 scale)');
    expect(out).toContain('MSFT: next report not scheduled yet');
    // Scheduled tickers come first
    expect(out.indexOf('AAPL')).toBeLessThan(out.indexOf('MSFT'));
  });

  it('is part of the full prompt before the question', () => {
    const p = buildPrompt(snapshot, { global: null, accounts: {} }, 'Q?', [], null, [], {}, { AAPL: aapl });
    expect(p.indexOf('EARNINGS & ANALYST CONSENSUS')).toBeGreaterThan(0);
    expect(p.indexOf('EARNINGS & ANALYST CONSENSUS')).toBeLessThan(p.indexOf('MY QUESTION'));
  });
});
