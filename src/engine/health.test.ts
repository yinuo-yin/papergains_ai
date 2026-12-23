import { describe, it, expect } from 'vitest';
import type { AssetType, Holding } from '../types';
import { consolidateHoldings } from './calc';
import { healthCheck, sectorOf, FUNDS, UNKNOWN } from './health';

// Values are market values: one share at that price, no quotes (no market data needed).
const holding = (ticker: string, value: number, account = 'A', assetType: AssetType = 'stock'): Holding =>
  ({ id: `${ticker}-${account}-${value}`, ticker, shares: 1, lastPrice: value, account, assetType });

const check = (holdings: Holding[], industries: Record<string, string | null> = {}) => {
  const positions = consolidateHoldings(holdings, {});
  return healthCheck(positions, positions, industries);
};
// `rest` fills the portfolio up to 100 with a fund, so each value reads as a percentage.
const of100 = (...holdings: Holding[]) =>
  [...holdings, holding('VTI', 100 - holdings.reduce((s, h) => s + h.lastPrice!, 0), 'A', 'etf')];

describe('healthCheck', () => {
  it('flags one company at 20% but not just under', () => {
    expect(check(of100(holding('AAA', 19.9))).largest).toMatchObject({ name: 'AAA', flagged: false });
    expect(check(of100(holding('AAA', 20))).largest).toMatchObject({ name: 'AAA', pct: 20, flagged: true });
  });

  it('adds the five largest companies and flags 50%', () => {
    const five = (last: number) => of100(...['A1', 'A2', 'A3', 'A4'].map(t => holding(t, 10)), holding('A5', last), holding('A6', 1));
    expect(check(five(9.9)).topFive).toMatchObject({ count: 5, flagged: false });
    expect(check(five(10)).topFive).toMatchObject({ pct: 50, flagged: true });
  });

  it('flags a sector at 40% but not just under', () => {
    const bank = (value: number) => check(of100(holding('AAA', value)), { AAA: 'Banking' }).sector!;
    expect(bank(39.9).over).toEqual([]);
    expect(bank(40).over).toEqual([{ name: 'Financials', pct: 40 }]);
  });

  it('counts funds and cash in the total but never flags them', () => {
    const h = check([holding('VTI', 60, 'A', 'etf'), holding('CASH', 30, 'A', 'cash'), holding('AAA', 10)]);
    expect(h.largest).toMatchObject({ name: 'AAA', pct: 10, flagged: false });
    expect(h.sector).toBeNull();
    expect(h.sectorWeights.map(s => s.sector)).toEqual([FUNDS, 'Cash', UNKNOWN]);
  });

  it('lists a ticker held in two accounts, not twice in one', () => {
    const h = check([holding('AAA', 25, 'A'), holding('AAA', 25, 'B'), holding('BBB', 25, 'A'), holding('BBB', 25.0, 'A'),
      holding('CASH', 5, 'A', 'cash'), holding('CASH', 5, 'B', 'cash')]);
    expect(h.overlaps).toEqual([{ ticker: 'AAA', accounts: ['A', 'B'], pct: 50 / 110 * 100 }]);
  });

  it('copes with an empty portfolio', () => {
    expect(check([])).toEqual({ largest: null, topFive: null, sector: null, sectorWeights: [], overlaps: [] });
  });
});

describe('sectorOf', () => {
  const position = (ticker: string) => consolidateHoldings([holding(ticker, 1)], {})[0];

  it('groups Finnhub industries, else uses the built-in list, else Unknown', () => {
    expect(sectorOf(position('NVDA'), 'Semiconductors')).toBe('Technology');
    expect(sectorOf(position('ZZZ'), 'Pharmaceuticals')).toBe('Healthcare');
    expect(sectorOf(position('NVDA'), null)).toBe('Technology');
    expect(sectorOf(position('JPM'), 'Something new')).toBe('Financials');
    expect(sectorOf(position('ZZZ'), undefined)).toBe(UNKNOWN);
    expect(sectorOf(position('GLD'), null)).toBe(FUNDS);
  });
});
