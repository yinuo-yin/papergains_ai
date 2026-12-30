import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import {
  SCREENSHOT_ACK_KEY, applyScreenshot, checkDrafts, giveScreenshotConsent, hasScreenshotConsent,
  rowStatus, newAccountNote, costNote, changesCash, screenshotAccount, screenshotEntries, toDrafts, toHolding,
} from './screenshot';

const held = (ticker: string, shares: number, costBasis?: number, account = 'Roth'): Holding =>
  ({ id: `${ticker}-${account}`, ticker, shares, costBasis, account, assetType: 'stock' });
const holdings = [held('AAPL', 10, 190.004), held('MSFT', 5, 400), held('VTI', 3), held('AAPL', 1, 100, 'Taxable')];
const rows = [{ ticker: 'AAPL', shares: 10, cost: 190 }, { ticker: 'MSFT', shares: 8 }, { ticker: 'NVDA', shares: 2, price: 120 }];
let n = 0;
const newId = () => `new-${++n}`;

describe('screenshot review', () => {
  it('turns read rows into drafts, summing cash lines apart', () => {
    const { rows, cash } = toDrafts([
      { ticker: ' aapl ', shares: 10, costPerShare: 190, marketValue: 2000 },
      { ticker: 'SPAXX**', shares: 500 },
      { ticker: 'CASH', shares: 20 },
    ]);
    // The money market line is the core position, so the other cash line is not added to it.
    expect(cash).toBe(500);
    expect(toDrafts([{ ticker: 'AAPL', shares: 1 }]).cash).toBeNull();
    expect(rows).toEqual([{ id: 0, ticker: 'AAPL', shares: '10', cost: '190', price: 200 }]);
    expect(toHolding({ ...rows[0], shares: '1,000', cost: '' })).toEqual({ ticker: 'AAPL', shares: 1000, cost: undefined, price: 200 });
  });

  it('counts buying power only when there is no other cash line, and flags it', () => {
    const margin = { ticker: 'CASH', shares: 900, cashKind: 'buying-power' as const };
    expect(toDrafts([margin])).toMatchObject({ rows: [], cash: 900, cashIsBuyingPower: true });
    expect(toDrafts([margin, { ticker: 'SPAXX', shares: 100 }])).toMatchObject({ cash: 100, cashIsBuyingPower: false });
    expect(toDrafts([])).toMatchObject({ cash: null, cashIsBuyingPower: false });
  });

  it('flags bad, cash and repeated rows', () => {
    const draft = (ticker: string, shares = '1', cost = '') => ({ id: 0, ticker, shares, cost });
    expect(checkDrafts([draft('AAPL'), draft('12'), draft('CASH'), draft('MSFT', '0'), draft('VTI', '1', 'x'), draft('KO'), draft('ko')]).map(Boolean))
      .toEqual([false, true, true, true, true, true, true]);
  });

  it('labels rows new, changed or unchanged for the picked account', () => {
    expect(rows.map(r => rowStatus(holdings, 'Roth', r))).toEqual(['unchanged', 'changed', 'new']);
    expect(rowStatus(holdings, 'Roth', { ticker: 'AAPL', shares: 10, cost: 180 })).toBe('changed');
    expect(rowStatus(holdings, 'Taxable', { ticker: 'MSFT', shares: 8 })).toBe('new');
  });

  it('sets shares, keeps cost when none is shown, adds new ones and deletes nothing', () => {
    const next = applyScreenshot(holdings, 'Roth', rows, newId);
    expect(next).toHaveLength(holdings.length + 1);
    expect(next[0]).toBe(holdings[0]);
    expect(next[1]).toMatchObject({ shares: 8, costBasis: 400 });
    expect(next[2]).toBe(holdings[2]);
    expect(next[4]).toMatchObject({ ticker: 'NVDA', shares: 2, lastPrice: 120, account: 'Roth' });
    expect(applyScreenshot(holdings, 'Roth', [rows[0]], newId)).toBe(holdings);
  });

  it('logs one line per change, each with its own time', () => {
    expect(screenshotEntries(holdings, 'Roth', rows, 1000)).toEqual([
      { at: 1000, text: 'Edited MSFT in Roth: now 8 shares' },
      { at: 1001, text: 'Added NVDA to Roth: 2 shares' },
    ]);
  });
});

describe('screenshot cost notes and cash', () => {
  it('says when a row has no cost, keeps one, or changes one', () => {
    expect(costNote(holdings, 'Roth', { ticker: 'NVDA', shares: 2 })).toEqual({ kind: 'none' });
    expect(costNote(holdings, 'Roth', { ticker: 'VTI', shares: 3 })).toEqual({ kind: 'none' });
    expect(costNote(holdings, 'Roth', { ticker: 'MSFT', shares: 8 })).toEqual({ kind: 'kept', cost: 400 });
    expect(costNote(holdings, 'Roth', { ticker: 'MSFT', shares: 8, cost: 410 })).toEqual({ kind: 'change', from: 400, to: 410 });
    expect(costNote(holdings, 'Roth', { ticker: 'AAPL', shares: 10, cost: 190 })).toBeNull();
  });

  it('sets the account cash when given, as one change with the rows', () => {
    const next = applyScreenshot(holdings, 'Roth', [rows[1]], newId, 250.5);
    expect(next.filter(h => h.assetType === 'cash')).toMatchObject([{ ticker: 'CASH', account: 'Roth', shares: 250.5 }]);
    expect(changesCash(next, 'Roth', 250.5)).toBe(false);
    expect(applyScreenshot(next, 'Roth', [], newId, 250.5)).toBe(next);
    expect(applyScreenshot(next, 'Roth', [], newId, 100).find(h => h.assetType === 'cash')?.shares).toBe(100);
    expect(screenshotEntries(holdings, 'Roth', [rows[1]], 5, 250.5).map(e => e.at)).toEqual([5, 6]);
    expect(screenshotEntries(holdings, 'Roth', [], 5, 250.5)[0].text).toContain('$250.50');
  });
});

describe('screenshot cost from an unlabelled per-share figure', () => {
  const draft = (row: Parameters<typeof toDrafts>[0][number]) => toDrafts([row]).rows[0];

  it('takes it as cost when shares at that figure do not make the value (a phone view with no price)', () => {
    const read = [
      { ticker: 'AAPL', shares: 10, perShare: 150, marketValue: 2000 },
      { ticker: 'MSFT', shares: 4, perShare: 300.25, marketValue: 1600 },
    ];
    const found = toDrafts(read).rows.map(toHolding);
    expect(found.map(r => r.cost)).toEqual([150, 300.25]);
    expect(costNote(holdings, 'Roth', found[0])).toEqual({ kind: 'change', from: 190.004, to: 150 });
  });

  it('takes a real price column as price, whatever the rounding', () => {
    expect(draft({ ticker: 'AAPL', shares: 10, perShare: 200, marketValue: 2000 })).toEqual({ id: 0, ticker: 'AAPL', shares: '10', cost: '', price: 200 });
    // 123.456 shares at 34.567 is 4267.50; the price is shown to the cent.
    expect(draft({ ticker: 'VTI', shares: 123.456, perShare: 34.57, marketValue: 4267.5 }).cost).toBe('');
    expect(draft({ ticker: 'VTI', shares: 123.456, perShare: 34.59, marketValue: 4267.5 }).cost).toBe('34.59');
  });

  it('allows for a value rounded to whole dollars', () => {
    // 3 shares at 101.37 is 304.11, shown as $304.
    expect(draft({ ticker: 'AAPL', shares: 3, perShare: 101.37, marketValue: 304 }).cost).toBe('');
    expect(draft({ ticker: 'AAPL', shares: 3, perShare: 101.6, marketValue: 304 }).cost).toBe('101.6');
  });

  it('lets a labelled cost win', () => {
    expect(draft({ ticker: 'AAPL', shares: 10, costPerShare: 180, perShare: 150, marketValue: 2000 }).cost).toBe('180');
  });

  it('marks a figure it cannot place: no value to check, or the price on a row of a cost column', () => {
    const alone = toHolding(draft({ ticker: 'MSFT', shares: 8, perShare: 400 }));
    expect(costNote(holdings, 'Roth', alone)).toEqual({ kind: 'kept', cost: 400, unplaced: true });
    expect(costNote(holdings, 'Roth', { ...alone, ticker: 'NVDA' })).toEqual({ kind: 'none', unplaced: true });
    const mixed = toDrafts([{ ticker: 'AAPL', shares: 10, perShare: 150, marketValue: 2000 }, { ticker: 'MSFT', shares: 8, perShare: 500, marketValue: 4000 }]).rows;
    expect(mixed.map(r => r.unplaced)).toEqual([undefined, true]);
  });
});

describe('screenshot cash lines', () => {
  const cash = (cashKind: 'core' | 'settled' | 'available' | 'buying-power', shares: number) => ({ ticker: 'CASH', shares, cashKind });

  it('counts a line listed twice once, and lists the copy as not used', () => {
    const read = toDrafts([cash('core', 12), cash('core', 12), cash('core', 5)]);
    expect(read.cash).toBe(17);
    expect(read.cashLines.map(l => l.used)).toEqual([true, false, true]);
  });

  it('prefers the money market line, then cash, and says which lines it used', () => {
    const read = toDrafts([cash('available', 59), cash('core', 12), cash('buying-power', 70)]);
    expect(read).toMatchObject({ cash: 12, cashIsBuyingPower: false });
    expect(read.cashLines).toEqual([
      { kind: 'available', amount: 59, used: false }, { kind: 'core', amount: 12, used: true }, { kind: 'buying-power', amount: 70, used: false },
    ]);
    expect(toDrafts([cash('available', 59), cash('settled', 20)]).cash).toBe(20);
    expect(toDrafts([cash('available', 59), cash('buying-power', 70)])).toMatchObject({ cash: 59, cashIsBuyingPower: false });
  });
});

describe('screenshot into a new account', () => {
  it('uses the typed name, or the existing account it only differs from in case', () => {
    expect(screenshotAccount('  Robinhood ', ['Roth'])).toBe('Robinhood');
    expect(screenshotAccount('roth', ['Roth'])).toBe('Roth');
    expect(screenshotAccount('  ', ['Roth'])).toBe('');
  });

  it('says when the new name is empty or already an account', () => {
    expect(newAccountNote(' ', ['Roth'])).toBe('Enter a name for the account.');
    expect(newAccountNote('roth', ['Roth'])).toBe('You already have Roth. These rows will update it.');
    expect(newAccountNote('Robinhood', ['Roth'])).toBeNull();
  });

  it('creates the account with the holdings, for a first-time user', () => {
    expect(applyScreenshot([], 'Robinhood', rows, newId).map(h => [h.account, h.ticker, h.shares]))
      .toEqual([['Robinhood', 'AAPL', 10], ['Robinhood', 'MSFT', 8], ['Robinhood', 'NVDA', 2]]);
  });
});

describe('screenshot consent', () => {
  it('is off until given on this device', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    expect(hasScreenshotConsent(storage)).toBe(false);
    giveScreenshotConsent(storage);
    expect(hasScreenshotConsent(storage)).toBe(true);
    expect(map.has(SCREENSHOT_ACK_KEY)).toBe(true);
  });
});
