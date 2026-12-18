import { describe, it, expect } from 'vitest';
import {
  MAX_ACTIVITY, appendActivity, describeTrade, describeEdit, describeRemoval, describeAccountRemoval,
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
