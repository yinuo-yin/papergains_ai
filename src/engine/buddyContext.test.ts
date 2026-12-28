import { describe, it, expect } from 'vitest';
import { buildBuddyContext, buddyPreview, BUDDY_RULES, type BuddyContextInput, isProfileBlank, profileText } from './buddyContext';
import { BUDDY_RULES as SERVER_RULES } from '../../api/_buddyRules';
import { emptyTickerEarnings, parseEpsHistory } from './earnings';
import type { PortfolioSnapshot, TickerEarnings } from '../types';

const snapshot = {
  asOf: '2026-12-09',
  totalValue: 987654, dayPnL: 4321, dayPnLPct: 0.4, totalPnL: 11111, totalPnLPct: 5,
  investedCost: 777777, investedPnL: 22222, investedPnLPct: 9,
  positions: [
    { ticker: 'AAPL', name: 'Apple Inc', shares: 123, costBasis: 91.5, lastPrice: 200, marketValue: 24600, totalCost: 11254.5, totalGainLoss: 13345.5, gainLossPct: 118.57, dayGainLoss: 333, weightPct: 61.234, assetType: 'stock', accounts: [{ account: 'Zed Brokerage 9876', shares: 123, marketValue: 24600 }] },
    { ticker: 'VTI', shares: 77, lastPrice: 250, marketValue: 15400, weightPct: 38.766, assetType: 'etf', accounts: [] },
  ],
  sectorWeights: [{ sector: 'Technology', weightPct: 61.2 }, { sector: 'Broad Market', weightPct: 38.8 }],
  concentrationFlags: ['Technology at 61.2% — exceeds 40% threshold', 'AAPL is 61.2% of portfolio — large single-stock position'],
  accounts: [{ account: 'Zed Brokerage 9876', value: 24600, weightPct: 61.2 }],
} as PortfolioSnapshot;

const aapl: TickerEarnings = {
  ...emptyTickerEarnings('AAPL'),
  next: { date: '2027-01-28', hour: 'amc', year: 2026, quarter: 4, epsEstimate: 2.4, epsActual: null, revenueEstimate: 1.3e11, revenueActual: null },
  history: parseEpsHistory([{ actual: 1.1, estimate: 1.0, period: '2026-06-30', year: 2026, quarter: 3 }]),
  analyst: [{ period: '2026-12-01', strongBuy: 10, buy: 10, hold: 0, sell: 0, strongSell: 0 }],
};

const input: BuddyContextInput = {
  snapshot,
  profile: {
    global: { goal: 'Retire in 20 years', style: 'steady', rules: 'no options', other: '', updatedAt: 1 },
    accounts: { 'Zed Brokerage 9876': { goal: 'Kids college', style: '', rules: '', other: '', updatedAt: 1 } },
  },
  accounts: ['Zed Brokerage 9876'],
  watchItems: [{ id: 'w1', ticker: 'NVDA', note: 'bought 50 shares at $120 for jane@example.com', addedAt: 1 }],
  buckets: { AAPL: 'exit-watch', VTI: 'add' },
  earnings: { AAPL: aapl, NVDA: { ...aapl, ticker: 'NVDA' } },
  includeProfile: false,
  holdings: [
    { id: '1', ticker: 'CASH', shares: 3000, account: 'Zed Brokerage 9876', assetType: 'cash' },
    { id: '2', ticker: 'AAPL', shares: 123, costBasis: 91.5, account: 'Zed Brokerage 9876', assetType: 'stock' },
  ],
  quotes: { AAPL: { ticker: 'AAPL', price: 200, changePct: 1.25, asOf: 0 } },
  watchData: { NVDA: { ticker: 'NVDA', price: 120, changePct: -2, low52: 80, high52: 160, fetchedAt: 0 } },
  ranges: { AAPL: { low52: 150, high52: 250 } },
  shareAmounts: false,
};

describe('buildBuddyContext', () => {
  const out = buildBuddyContext(input);

  it('with amounts off, contains no dollar signs, share counts, names or notes', () => {
    expect(out).not.toContain('$');
    for (const secret of ['987654', '4321', '777777', '24600', '15400', '91.5', '11254', '13345', '123 ', 'shares', '3000', '3,000', 'Zed', '9876', 'Apple Inc', 'jane@', 'uid', 'bought 50']) {
      expect(out).not.toContain(secret);
    }
    expect(buildBuddyContext({ ...input, includeProfile: true })).not.toContain('Zed');
    expect(BUDDY_RULES).not.toContain('$');
  });

  it('with amounts on, adds shares, values, cost and cash by "Account N", never account names or notes', () => {
    const shared = buildBuddyContext({ ...input, shareAmounts: true, includeProfile: true });
    expect(shared).toContain('123 shares; value $24,600; cost $91.50 per share; total gain/loss +$13,346');
    expect(shared).toContain('77 shares; value $15,400; cost not recorded');
    expect(shared).toContain('Total value (including cash): $43,000');
    expect(shared).toContain('Total cash: $3,000\n  Account 1 cash: $3,000');
    for (const secret of ['Zed', '9876', 'Apple Inc', 'jane@', 'bought 50']) expect(shared).not.toContain(secret);
  });

  it('gives public market data for held and watched tickers, heaviest holding first', () => {
    expect(out).toContain('price 200.00; day +1.3%; 52-week 150.00 to 250.00 (at 50% of the range)');
    expect(out).toContain('  NVDA: price 120.00; day -2.0%; 52-week 80.00 to 160.00 (at 50% of the range)');
    expect(out).toContain('NVDA (watching): next report 2027-01-28');
    const reversed = buildBuddyContext({ ...input, snapshot: { ...snapshot, positions: [...snapshot.positions].reverse() } });
    expect(reversed.indexOf('AAPL (stock)')).toBeLessThan(reversed.indexOf('VTI (etf)'));
  });

  it('keeps the rules out of the summary (the server adds them) but shows them in the preview', () => {
    expect(out).not.toContain(BUDDY_RULES);
    expect(buddyPreview(out)).toBe(`${BUDDY_RULES}\n\n${out}`);
    expect(SERVER_RULES).toBe(BUDDY_RULES);
    expect(BUDDY_RULES).toContain('Never invent numbers');
    expect(BUDDY_RULES).toContain('not financial advice');
  });

  it('matches snapshot weights, sector mix and flags', () => {
    expect(out).toContain('AAPL (stock): 61.2% of portfolio, +118.6% gain/loss');
    expect(out).toContain('VTI (etf): 38.8% of portfolio');
    expect(out).toContain('Technology: 61.2%');
    expect(out).toContain('exceeds 40% threshold');
  });

  it('lists board labels and watched tickers only', () => {
    expect(out).toContain('Considering selling: AAPL');
    expect(out).toContain('Want to add more: VTI');
    expect(out).toContain('WATCHING (not owned) ---\n  NVDA:');
  });

  it('includes public earnings facts without dollar signs', () => {
    expect(out).toContain('EPS estimate 2.40, revenue 130.00B');
    expect(out).toContain('→ Buy');
  });

  it('includes profile text only when asked, with accounts relabelled', () => {
    expect(out).not.toContain('Retire in 20 years');
    const withProfile = buildBuddyContext({ ...input, includeProfile: true });
    expect(withProfile).toContain('Retire in 20 years');
    expect(withProfile).toContain('Account 1:\n  Goal & horizon: Kids college');
  });

  it('survives missing data', () => {
    const empty = buildBuddyContext({ ...input, snapshot: { ...snapshot, positions: [{ ...snapshot.positions[1], gainLossPct: undefined }], sectorWeights: [], concentrationFlags: [] }, buckets: {}, watchItems: [], earnings: {} });
    expect(empty).toMatch(/VTI \(etf\): 38.8% of portfolio; price 250.00$/);
    expect(empty).not.toContain('WATCHING');
    expect(buildBuddyContext({ ...input, snapshot: { ...snapshot, positions: [], sectorWeights: [], concentrationFlags: [] }, buckets: {}, watchItems: [], earnings: {} })).toContain('HOLDINGS');
  });
});

describe('a blank profile', () => {
  const blank = { goal: ' ', style: '', rules: '', other: '', updatedAt: 1 };

  it('has no text in any box, so nothing is sent', () => {
    const profile = { global: blank, accounts: { A: blank } };
    expect(isProfileBlank(profile, ['A'])).toBe(true);
    expect(profileText(profile, ['A'])).toBe('');
    expect(isProfileBlank({ global: null, accounts: { A: { ...blank, rules: 'No tobacco.' } } }, ['A'])).toBe(false);
  });
});
