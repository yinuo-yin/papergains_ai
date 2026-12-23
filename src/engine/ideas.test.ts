import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { buildSnapshot } from './calc';
import { beforeAfter, buildIdeaRequest, cashSummary, holdingsKey, ideaAccount, ideaHoldings, ideaScope, isAutoRefreshDue, isRefreshDue, sectorShares } from './ideas';

const h = (ticker: string, value: number, account = 'Taxable', assetType: Holding['assetType'] = 'stock'): Holding =>
  ({ id: `${ticker}-${account}`, ticker, shares: value, lastPrice: 1, account, assetType });
const holdings = [h('AAPL', 450), h('JNJ', 30), h('VTI', 320, 'Roth', 'etf'), h('CASH', 150, 'Roth', 'cash'), h('CASH', 50, 'Taxable', 'cash')];
const positions = buildSnapshot(holdings, {}).positions;

describe('ideas sums', () => {
  it('splits cash by account', () => {
    const cash = cashSummary(positions);
    expect(cash).toMatchObject({ value: 200, pct: 20 });
    expect(cash.accounts).toEqual([{ account: 'Roth', value: 150, pct: 15 }, { account: 'Taxable', value: 50, pct: 5 }]);
  });

  it('counts money market funds as cash once, and leaves them out of what is sent as holdings', () => {
    const withMm = buildSnapshot([...holdings, h('FDRXX', 100, 'Taxable'), h('SPAXX', 50, 'Roth', 'cash')], {}).positions;
    expect(cashSummary(withMm)).toMatchObject({ value: 350 });
    const sent = buildIdeaRequest(withMm, {}, 'Best fit for me', null);
    expect(sent.holdings.map(x => x.ticker)).not.toContain('FDRXX');
    expect(sent.cashPct).toBe(30.4);
  });

  it('marks crowded and thin sectors', () => {
    const shares = sectorShares(positions, {});
    expect(shares[0]).toEqual({ sector: 'Technology', pct: 45, state: 'crowded' });
    expect(shares.find(s => s.sector === 'Healthcare')).toEqual({ sector: 'Healthcare', pct: 3, state: 'thin' });
  });

  it('works out before and after for a company and a fund with part of the cash', () => {
    expect(beforeAfter('Healthcare', positions, {}, 10)).toEqual({ label: 'Healthcare', before: 3, after: 13 });
    expect(beforeAfter('Funds (not broken down)', positions, {}, 20)).toEqual({ label: 'Funds', before: 32, after: 52 });
  });

  it('sends percentages and tickers, without cash rows or an empty profile', () => {
    const request = buildIdeaRequest(positions, {}, 'best', null);
    expect(request.cashPct).toBe(20);
    expect(request.holdings).toEqual([{ ticker: 'AAPL', pct: 45 }, { ticker: 'VTI', pct: 32 }, { ticker: 'JNJ', pct: 3 }]);
    expect(request).not.toHaveProperty('profile');
  });
});

describe('demo holdings', () => {
  const demo = { ...h('KO', 10), id: 'seed-ko' };

  it('are left out beside your own, and alone count as the demo', () => {
    expect(ideaHoldings([...holdings, demo])).toEqual({ demo: false, holdings });
    expect(ideaHoldings([demo])).toEqual({ demo: true, holdings: [demo] });
  });
});

describe('refresh rules', () => {
  const tried = { day: '2026-12-23', key: holdingsKey(holdings) };

  it('asks on a new day or a trade, not on a rename', () => {
    expect(isRefreshDue(undefined, tried.day, tried.key)).toBe(true);
    expect(isRefreshDue(tried, tried.day, tried.key)).toBe(false);
    expect(isRefreshDue(tried, '2026-12-24', tried.key)).toBe(true);
    expect(isRefreshDue(tried, tried.day, holdingsKey([...holdings, h('KO', 1)]))).toBe(true);
    expect(holdingsKey(holdings.map(x => ({ ...x, account: `${x.account} renamed` })))).toBe(tried.key);
  });
});

describe('one account', () => {
  const roth = buildSnapshot(holdings.filter(x => x.account === 'Roth'), {}).positions;

  it('takes cash and sector shares within the account', () => {
    expect(cashSummary(roth).pct).toBeCloseTo((150 / 470) * 100);
    expect(cashSummary(roth).accounts.map(a => a.account)).toEqual(['Roth']);
    expect(sectorShares(roth, {}).every(s => s.pct === 0)).toBe(true);
    expect(beforeAfter('Funds (not broken down)', roth, {}, 0).before).toBeCloseTo((320 / 470) * 100);
  });

  it('sends no account names or amounts', () => {
    const answers = (goal: string) => ({ goal, style: '', rules: '', other: '', updatedAt: 0 });
    const profile = { global: answers('Grow'), accounts: { Roth: answers('Retire'), Taxable: answers('House') } };
    const sent = buildIdeaRequest(roth, {}, 'best', { profile, accounts: ['Roth'] });
    expect(sent).toMatchObject({ cashPct: 31.9, holdings: [{ ticker: 'VTI', pct: 68.1 }] });
    expect(JSON.stringify(sent)).not.toMatch(/Roth|Taxable|House|150|320|470/);
  });

  it('narrows only to an account that has holdings, and never asks by itself', () => {
    expect(ideaAccount(holdings, 'Roth')).toBe('Roth');
    expect(ideaAccount(holdings, 'all')).toBeNull();
    expect(ideaScope(null)).not.toBe(ideaScope('all'));
    expect(isAutoRefreshDue(null, undefined, '2026-12-23', 'k')).toBe(true);
    expect(isAutoRefreshDue('Roth', undefined, '2026-12-23', 'k')).toBe(false);
  });
});
