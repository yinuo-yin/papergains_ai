import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { appendActivity, redateActivity, removeActivity, type ActivityEntry } from './activity';
import { applyTrade, applyTrades, cashTooSmall, tradeEntries, type Trade } from './trade';
import { consolidateHoldings } from './calc';
import { snapshotChange, canUndo, undoChange } from './undo';

const row = (id: string, ticker: string, shares: number, assetType: Holding['assetType'] = 'stock'): Holding =>
  ({ id, ticker, shares, costBasis: 10, lastPrice: 10, account: 'Test', assetType });
const start = [row('c', 'CASH', 1000, 'cash'), row('a', 'AAA', 10), row('b', 'BBB', 5)];
const trade = (ticker: string, deltaShares: number, price = 20): Trade =>
  ({ ticker, account: 'Test', deltaShares, price, date: '2026-12-20' });

describe('applyTrade', () => {
  it('keeps the average cost for a buy with no price', () => {
    const next = applyTrade(start, 'AAA', 'Test', 10, 0, 'x');
    expect(next[1]).toMatchObject({ shares: 20, costBasis: 10 });
  });
});

describe('batch of trades', () => {
  const trades = [trade('AAA', 5), trade('BBB', -5), trade('NEW', 2), trade('AAA', 5)];
  let id = 0;
  const next = applyTrades(start, trades, () => `n${id++}`);
  const entries = tradeEntries(start, trades, 100);

  it('logs one line per trade, each with its own time', () => {
    expect(entries.map(e => e.at)).toEqual([100, 101, 102, 103]);
    const redated = redateActivity(entries, entries[0], '2026-01-01');
    expect(redated.filter(e => e.date === '2026-01-01')).toHaveLength(1);
  });

  it('one undo restores shares, cost, cash and the log', () => {
    const snap = snapshotChange(start, next);
    expect(canUndo(next, snap)).toBe(true);
    const undone = undoChange(next, snap);
    expect(undone).toHaveLength(start.length);
    expect(undone).toEqual(expect.arrayContaining(start));
    const older: ActivityEntry = { at: 1, text: 'Older' };
    const log = entries.reduce(appendActivity, [older]);
    expect(removeActivity(redateActivity(log, entries[1], '2026-01-01'), entries)).toEqual([older]);
  });

  it('does not log demo holdings', () => {
    expect(tradeEntries([row('seed-a', 'AAA', 1)], [trade('AAA', 1)], 100)).toEqual([]);
  });
});

describe('adding cash with Record buy/sell', () => {
  const held: Holding[] = [{ id: '1', ticker: 'AAPL', shares: 2, costBasis: 100, lastPrice: 150, account: 'A', assetType: 'stock' }];

  it('buying CASH with no price adds cash and leaves the rest alone', () => {
    const once = applyTrade(held, 'CASH', 'A', 500, 0, 'new');
    expect(once[0]).toEqual(held[0]);
    expect(once[1]).toMatchObject({ ticker: 'CASH', shares: 500, lastPrice: 1, assetType: 'cash' });
    expect(applyTrade(once, 'CASH', 'A', 100, 0, 'x')[1]).toMatchObject({ shares: 600, lastPrice: 1 });
  });
});

describe('buying more of a holding with no average cost', () => {
  const unknown: Holding = { ...row('a', 'AAA', 10), costBasis: undefined };

  it('keeps the cost unknown instead of counting the old shares as free', () => {
    expect(applyTrade([unknown], 'AAA', 'Test', 10, 100, 'x')[0]).toMatchObject({ shares: 20, costBasis: undefined });
  });

  it('shows no gain when another account of the same ticker has a cost', () => {
    const other: Holding = { ...row('b', 'AAA', 10), account: 'Other' };
    const [position] = consolidateHoldings([unknown, other], {});
    expect(position).toMatchObject({ costBasis: undefined, totalGainLoss: undefined, gainLossPct: undefined });
  });
});

describe('fractional shares', () => {
  it('removes the row once 0.1 + 0.2 is all sold', () => {
    const bought = applyTrades([], [trade('AAA', 0.1), trade('AAA', 0.2)], () => 'n');
    expect(bought[0].shares).toBe(0.3);
    expect(applyTrade(bought, 'AAA', 'Test', -0.3, 20, 'x')).toEqual([]);
  });

  it('sells a holding saved with float leftovers in full', () => {
    expect(applyTrade([row('a', 'AAA', 0.7999999999999999)], 'AAA', 'Test', -0.8, 20, 'x')).toEqual([]);
  });
});

describe('a buy bigger than the cash', () => {
  it('is reported, and leaves the cash as it was', () => {
    expect(cashTooSmall(start, 'AAA', 'Test', 100, 20)).toBe(true);
    expect(applyTrade(start, 'AAA', 'Test', 100, 20, 'x')[0].shares).toBe(1000);
  });

  it('is not reported for a buy the cash covers exactly, a sale, or a buy with no price', () => {
    expect(cashTooSmall([row('c', 'CASH', 0.3, 'cash')], 'AAA', 'Test', 3, 0.1)).toBe(false);
    expect(cashTooSmall(start, 'AAA', 'Test', -100, 20)).toBe(false);
    expect(cashTooSmall(start, 'AAA', 'Test', 100, 0)).toBe(false);
  });
});
