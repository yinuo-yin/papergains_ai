import { describe, it, expect } from 'vitest';
import { importNames } from './accountNames';
import { buildBuddyContext, buddyPreview, BUDDY_RULES, type BuddyContextInput, isProfileBlank, profileText, sentNames } from './buddyContext';
import { BUDDY_RULES as SERVER_RULES } from '../../api/_buddyRules';
import { emptyTickerEarnings, parseEpsHistory } from './earnings';
import type { Holding, TickerEarnings } from '../types';

const ZED = 'Zed Brokerage';
const ROTH = 'Roth Nest Egg';

const aapl: TickerEarnings = {
  ...emptyTickerEarnings('AAPL'),
  next: { date: '2027-01-28', hour: 'amc', year: 2026, quarter: 4, epsEstimate: 2.4, epsActual: null, revenueEstimate: 1.3e11, revenueActual: null },
  history: parseEpsHistory([{ actual: 1.1, estimate: 1.0, period: '2026-06-30', year: 2026, quarter: 3 }]),
  analyst: [{ period: '2026-12-01', strongBuy: 10, buy: 10, hold: 0, sell: 0, strongSell: 0 }],
};

const holding = (account: string, ticker: string, shares: number, costBasis?: number, lastPrice = 100, assetType: Holding['assetType'] = 'stock'): Holding =>
  ({ id: `${account}-${ticker}`, ticker, account, shares, costBasis, lastPrice, assetType, name: `${ticker} Incorporated` });

const input: BuddyContextInput = {
  holdings: [
    holding(ZED, 'AAPL', 123, 91.5, 200),
    holding(ZED, 'CASH', 3000, undefined, 1, 'cash'),
    holding(ROTH, 'AAPL', 10, 150, 200),
    holding(ROTH, 'VTI', 77, undefined, 250, 'etf'),
  ],
  quotes: { AAPL: { ticker: 'AAPL', price: 200, changePct: 1.25, asOf: 0 } },
  profile: {
    global: { goal: 'Retire in 20 years', style: 'steady', rules: 'no options', other: '', updatedAt: 1 },
    accounts: { [ZED]: { goal: 'Kids college', style: '', rules: '', other: '', updatedAt: 1 } },
  },
  accounts: [ROTH, ZED],
  viewing: 'all',
  watchItems: [{ id: 'w1', ticker: 'NVDA', note: 'bought 50 shares at $120 for jane@example.com', addedAt: 1 }],
  buckets: { AAPL: 'exit-watch', VTI: 'add' },
  earnings: { AAPL: aapl, NVDA: { ...aapl, ticker: 'NVDA' } },
  includeProfile: false,
  watchData: { NVDA: { ticker: 'NVDA', price: 120, changePct: -2, low52: 80, high52: 160, fetchedAt: 0 } },
  ranges: { AAPL: { low52: 150, high52: 250 } },
  shareAmounts: true,
};

const block = (out: string, title: string) => out.split('\n\n').find(s => s.startsWith(`--- ${title}`)) ?? '';
const NEVER = ['jane@', 'bought 50', 'Incorporated', 'uid'];

describe('the summary with amounts and account names shared', () => {
  const out = buildBuddyContext(input);

  it('gives each account its own name, totals, cash, flags and rows', () => {
    const zed = block(out, `ACCOUNT: ${ZED}`);
    expect(zed).toContain('value $27,600 | cash $3,000 | invested $11,255 | gain/loss +$13,346 (+118.6%)');
    expect(zed).toContain('AAPL | 123 sh | $24,600 | 89.1% of acct | cost $91.50 | +118.6%');
    expect(zed).toContain('AAPL is 89.1% of this account');
    expect(zed).not.toContain('VTI');
    const roth = block(out, `ACCOUNT: ${ROTH}`);
    expect(roth).toContain('AAPL | 10 sh | $2,000 | 9.4% of acct | cost $150.00 | +33.3%');
    expect(roth).toContain('VTI | 77 sh | $19,250 | 90.6% of acct\n');
    expect(roth).toContain('cash $0');
    expect(block(out, 'WHOLE PORTFOLIO')).toContain('value $48,850 | cash $3,000');
  });

  it('includes an account\'s strategy without the box, and the shared text only with it', () => {
    expect(block(out, `ACCOUNT: ${ZED}`)).toContain('strategy:\n  Goal & horizon: Kids college');
    expect(block(out, `ACCOUNT: ${ROTH}`)).not.toContain('strategy');
    expect(out).not.toContain('Retire in 20 years');
    const withProfile = buildBuddyContext({ ...input, includeProfile: true });
    expect(withProfile).toContain('Retire in 20 years');
    expect(withProfile.split('Kids college')).toHaveLength(2);
  });

  it('gives market data once per ticker, and watched tickers apart', () => {
    expect(block(out, 'MARKET DATA')).toContain('AAPL | stock | 54.5% of portfolio | price 200.00 | day +1.3% | 52-week 150.00 to 250.00 (at 50% of the range) | earnings 2027-01-28');
    expect(block(out, 'MARKET DATA')).toContain('beat 1/1, avg surprise +10.0% | analysts Buy 1.50');
    expect(out.split('price 200.00')).toHaveLength(2);
    expect(block(out, 'WATCHING')).toContain('NVDA | price 120.00 | day -2.0%');
    expect(out).toContain('Considering selling: AAPL');
  });

  it('never gives watch notes, company names or personal details', () => {
    for (const secret of NEVER) expect(out).not.toContain(secret);
  });

  it('is the same whatever page is open, apart from the line naming it', () => {
    expect(out).toContain('Member is viewing: All accounts');
    const onRoth = buildBuddyContext({ ...input, viewing: ROTH });
    expect(onRoth).toContain(`Member is viewing: ${ROTH}`);
    expect(onRoth.replace(`viewing: ${ROTH}`, 'viewing: All accounts')).toBe(out);
  });

  it('leaves out value and weight until a price is known', () => {
    const unpriced = buildBuddyContext({ ...input, holdings: [holding(ROTH, 'MSFT', 5, 400, 0)] });
    expect(block(unpriced, `ACCOUNT: ${ROTH}`)).toContain('MSFT | 5 sh | cost $400.00');
    expect(unpriced).not.toContain('-100');
  });

  it('stays short for two accounts with twenty holdings', () => {
    const tickers = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'AMD', 'AVGO', 'ORCL'];
    const holdings = [ZED, ROTH].flatMap(a => tickers.map(t => holding(a, t, 12.3456, 91.25, 234.56)));
    const earnings = Object.fromEntries(tickers.map(t => [t, { ...aapl, ticker: t }]));
    const ranges = Object.fromEntries(tickers.map(t => [t, { low52: 150, high52: 250 }]));
    expect(buildBuddyContext({ ...input, holdings, earnings, ranges }).length).toBeLessThan(5000);
  });
});

describe('account numbers in account names', () => {
  const NUMBERED = ['Roth IRA 4821', 'Roth IRA 9910', 'Individual - TOD Z12345678', 'Acme 401(k) 1234-5678', 'Fund 2'];

  it('are masked, keeping plan types and telling accounts apart', () => {
    expect([...sentNames(NUMBERED).values()]).toEqual(
      ['Roth IRA ****', 'Roth IRA **** #2', 'Individual - TOD Z****', 'Acme 401(k) ****-****', 'Fund 2']);
  });

  it('leave a year standing alone', () => {
    const years = ['Target 2045', '目标2045年', 'College (1999)'];
    expect([...sentNames(years).values()]).toEqual(years);
    expect([...sentNames(['Acct 2045-1234', 'Acct 1234-2045', 'Card ...2045', 'IRA x2045', 'Fund 2100', 'No 12045']).values()]).toEqual(
      ['Acct ****-****', 'Acct ****-**** #2', 'Card ...****', 'IRA x****', 'Fund ****', 'No ****']);
  });

  it('mask the ending an import adds, even when it looks like a year', () => {
    const found = ['X00002045', 'X00001999', 'X00002031'].map(accountNumber => ({ accountNumber, suggestedName: 'Individual - TOD' }));
    const made = Object.values(importNames(found, {}, []));
    expect([...sentNames(made).values()]).toEqual(['Individual - TOD', 'Individual - TOD ****', 'Individual - TOD **** #2']);
    expect([...sentNames(['Roth IRA 2045 2', 'Standby 2045', 'Card ending in 2045']).values()]).toEqual(
      ['Roth IRA **** 2', 'Standby ****', 'Card ending in ****']);
    const goals = ['Retire by 2045', 'Class of 2030', '目标 2045', '2045 Target Fund'];
    expect([...sentNames(goals).values()]).toEqual(goals);
  });

  it('never reach the summary, shared or not', () => {
    const numbered = { ...input, accounts: NUMBERED, holdings: NUMBERED.map(a => holding(a, 'AAPL', 1, 100)), viewing: NUMBERED[0], includeProfile: true,
      profile: { global: null, accounts: { [NUMBERED[0]]: { goal: 'Grow', style: '', rules: '', other: '', updatedAt: 1 } } } };
    for (const shareAmounts of [true, false]) {
      const out = buildBuddyContext({ ...numbered, shareAmounts });
      for (const digits of ['4821', '9910', '12345678', '1234-', '5678']) expect(out).not.toContain(digits);
    }
    expect(buildBuddyContext(numbered)).toContain('Member is viewing: Roth IRA ****\n');
  });
});

describe('the summary with sharing off', () => {
  const off = { ...input, shareAmounts: false };
  const out = buildBuddyContext(off);

  it('has no dollar signs, share counts, account names or notes', () => {
    expect(out).not.toContain('$');
    for (const secret of ['Zed', 'Nest', '48,850', '48850', '24,600', '91.5', '123 ', ' sh ', 'shares', '3,000', 'viewing', 'Kids', ...NEVER]) expect(out).not.toContain(secret);
    const withProfile = buildBuddyContext({ ...off, includeProfile: true, viewing: ZED });
    expect(withProfile).toContain('Account 2:\n  Goal & horizon: Kids college');
    expect(withProfile).not.toContain('Zed');
    expect(BUDDY_RULES).not.toContain('$');
  });

  it('is the combined portfolio whatever page is open', () => {
    expect(out).toContain('AAPL (stock): 54.5% of portfolio, +');
    expect(out).toContain('VTI (etf): 39.4% of portfolio');
    expect(out).toContain('CONCENTRATION FLAGS');
    expect(out).toContain('EPS estimate 2.40, revenue 130.00B');
    expect(out).toContain('  NVDA: price 120.00; day -2.0%; 52-week 80.00 to 160.00 (at 50% of the range)');
    expect(buildBuddyContext({ ...off, viewing: ROTH })).toBe(out);
  });

  it('survives an empty portfolio', () => {
    expect(buildBuddyContext({ ...off, holdings: [], buckets: {}, watchItems: [], earnings: {} })).toContain('HOLDINGS');
  });
});

describe('the rules', () => {
  it('are the server\'s, shown in the preview and not part of the summary', () => {
    const out = buildBuddyContext(input);
    expect(out).not.toContain(BUDDY_RULES);
    expect(buddyPreview(out)).toBe(`${BUDDY_RULES}\n\n${out}`);
    expect(SERVER_RULES).toBe(BUDDY_RULES);
    expect(BUDDY_RULES).toContain('Never invent numbers');
    expect(BUDDY_RULES).toContain('not financial advice');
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
