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
  earnings: { AAPL: aapl },
  includeProfile: false,
};

describe('buildBuddyContext', () => {
  const out = buildBuddyContext(input);

  it('contains no dollar signs or private numbers, names or notes', () => {
    expect(out).not.toContain('$');
    for (const secret of ['987654', '4321', '777777', '24600', '15400', '91.5', '11254', '13345', '123 ', 'Zed', '9876', 'Apple Inc', 'jane@', 'uid', 'bought 50']) {
      expect(out).not.toContain(secret);
    }
    expect(buildBuddyContext({ ...input, includeProfile: true })).not.toContain('Zed');
    expect(BUDDY_RULES).not.toContain('$');
  });

  it('keeps the rules out of the summary (the server adds them) but shows them in the preview', () => {
    expect(out).not.toContain(BUDDY_RULES);
    expect(buddyPreview(out)).toBe(`${BUDDY_RULES}\n\n${out}`);
    expect(SERVER_RULES).toBe(BUDDY_RULES);
    expect(BUDDY_RULES).toContain('Never compute or fabricate');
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
    expect(out).toContain('WATCHING (not owned) ---\n  NVDA');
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
    expect(empty).toMatch(/VTI \(etf\): 38.8% of portfolio$/);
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
