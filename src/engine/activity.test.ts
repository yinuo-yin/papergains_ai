import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Holding } from '../types';
import {
  diffAccount, describeImport, isTradeDate, entryDay, redateActivity,
  MAX_ACTIVITY, appendActivity, describeTrade, describeEdit, describeRemoval, describeAccountRemoval, describeRename,
} from './activity';

describe('activity text', () => {
  it('describes buys and sells with and without a price', () => {
    expect(describeTrade('aapl', 5, 180, 'Taxable')).toBe('Bought 5 AAPL at $180.00 in Taxable');
    expect(describeTrade('KO', -3, 0, 'Roth IRA')).toBe('Sold 3 KO in Roth IRA');
  });

  it('describes edits and removals', () => {
    expect(describeEdit('vti', 'Taxable', 12.5)).toBe('Edited VTI in Taxable: now 12.5 shares');
    expect(describeRemoval('ko', 'Taxable')).toBe('Removed KO from Taxable');
    expect(describeRemoval('ko', null)).toBe('Removed KO from all accounts');
    expect(describeAccountRemoval('Roth IRA', 1)).toBe('Removed account Roth IRA (1 holding)');
    expect(describeRename('Individual - TOD', 'Taxable')).toBe('Renamed Individual - TOD to Taxable');
    expect(describeAccountRemoval('Taxable', 5)).toBe('Removed account Taxable (5 holdings)');
  });
});

describe('appendActivity', () => {
  it('puts the newest entry first', () => {
    const log = appendActivity([{ at: 1, text: 'old' }], { at: 2, text: 'new' });
    expect(log.map(e => e.text)).toEqual(['new', 'old']);
  });

  it('never exceeds the cap and drops the oldest', () => {
    let log = [] as ReturnType<typeof appendActivity>;
    for (let i = 0; i < MAX_ACTIVITY + 25; i++) log = appendActivity(log, { at: i, text: `e${i}` });
    expect(log).toHaveLength(MAX_ACTIVITY);
    expect(log[0].text).toBe(`e${MAX_ACTIVITY + 24}`);
    expect(log.at(-1)!.text).toBe('e25');
  });
});

const h = (ticker: string, shares: number, costBasis?: number, lastPrice = 10): Holding =>
  ({ id: `t-${ticker}-${shares}`, ticker, shares, costBasis, lastPrice, account: 'Test', assetType: 'stock' });

describe('diffAccount and import text', () => {
  const before = [h('AAA', 10, 5), h('BBB', 4, 8), h('CCC', 2, 3), h('DDD', 1, 1)];
  const after = [h('aaa', 10, 5, 99), h('BBB', 6, 8), h('CCC', 2, 4), h('EEE', 7), h('FFF', 1)];

  it('counts new, sold out and changed; price alone is not a change', () => {
    expect(diffAccount(before, after)).toEqual({ added: 2, soldOut: 1, changed: 2 });
  });

  it('handles an empty side', () => {
    expect(diffAccount([], after)).toEqual({ added: 5, soldOut: 0, changed: 0 });
    expect(diffAccount(before, [])).toEqual({ added: 0, soldOut: 4, changed: 0 });
  });

  it('writes the summary line, skipping zero parts', () => {
    expect(describeImport([{ account: 'Fidelity', diff: { added: 2, soldOut: 1, changed: 3 } }]))
      .toBe('Fidelity import: 2 new, 1 sold out, 3 changed');
    expect(describeImport([{ account: 'Roth', diff: { added: 0, soldOut: 0, changed: 0 } }])).toBe('Roth import: no changes');
    expect(describeImport([
      { account: 'A', diff: { added: 1, soldOut: 0, changed: 0 } },
      { account: 'B', diff: { added: 0, soldOut: 2, changed: 0 } },
    ])).toBe('Import: A 1 new; B 2 sold out');
  });
});

describe('trade dates', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('accepts today and earlier, refuses future, empty and malformed days', () => {
    expect(isTradeDate('2026-03-05', '2026-03-05')).toBe(true);
    expect(isTradeDate('2025-12-31', '2026-03-05')).toBe(true);
    expect(isTradeDate('2026-03-06', '2026-03-05')).toBe(false);
    expect(isTradeDate('', '2026-03-05')).toBe(false);
    expect(isTradeDate('20250-01-01', '2026-03-05')).toBe(false);
    expect(isTradeDate('1970-01-01', '2026-03-05')).toBe(true);
    expect(isTradeDate('1969-12-31', '2026-03-05')).toBe(false);
    expect(isTradeDate('0025-03-05', '2026-03-05')).toBe(false);
  });

  it('shows the picked day in a US time zone, and the recorded day without one', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    expect(entryDay({ at: 0, text: 'x', date: '2026-03-05' }).getDate()).toBe(5);
    expect(entryDay({ at: 1234, text: 'x' }).getTime()).toBe(1234);
  });

  it('re-dates only the matching entry and leaves at and text alone', () => {
    const log = [{ at: 2, text: 'new' }, { at: 1, text: 'old' }];
    expect(redateActivity(log, log[1], '2026-01-02')).toEqual([log[0], { at: 1, text: 'old', date: '2026-01-02' }]);
  });
});
