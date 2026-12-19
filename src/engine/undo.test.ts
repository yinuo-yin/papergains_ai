import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { applyTrade, upsertHolding } from './trade';
import { snapshotChange, canUndo, undoChange } from './undo';

const row = (id: string, ticker: string, shares: number, assetType: Holding['assetType'] = 'stock'): Holding =>
  ({ id, ticker, shares, costBasis: 10, lastPrice: 10, account: 'Test', assetType });

const start = [row('c', 'CASH', 1000, 'cash'), row('a', 'AAA', 10), row('b', 'BBB', 5)];

describe('undo snapshot', () => {
  it('after a buy, undo restores the previous holdings', () => {
    const next = applyTrade(start, 'AAA', 'Test', 5, 20, 'new');
    const snap = snapshotChange(start, next);
    expect(snap.before.map(r => r.id).sort()).toEqual(['a', 'c']);
    expect(canUndo(next, snap)).toBe(true);
    expect(undoChange(next, snap)).toEqual(expect.arrayContaining(start));
    expect(undoChange(next, snap)).toHaveLength(start.length);
  });

  it('after a removal, undo brings the row back', () => {
    const next = start.filter(r => r.ticker !== 'BBB');
    const snap = snapshotChange(start, next);
    expect(canUndo(next, snap)).toBe(true);
    expect(undoChange(next, snap)).toEqual(expect.arrayContaining(start));
  });

  it('after an import-style replace, undo restores the old account', () => {
    const next = [row('n1', 'AAA', 3), row('n2', 'ZZZ', 1)];
    const snap = snapshotChange(start, next);
    expect(undoChange(next, snap)).toEqual(expect.arrayContaining(start));
    expect(undoChange(next, snap)).toHaveLength(3);
  });

  it('refuses when a touched row changed since', () => {
    const next = applyTrade(start, 'AAA', 'Test', 5, 20, 'new');
    const snap = snapshotChange(start, next);
    expect(canUndo(upsertHolding(next, 'AAA', 'Test', { shares: 99 }, 'x'), snap)).toBe(false);
    expect(canUndo(next.filter(r => r.id !== 'c'), snap)).toBe(false);
  });

  it('refuses when a removed holding was added back by hand', () => {
    const next = start.filter(r => r.ticker !== 'BBB');
    const snap = snapshotChange(start, next);
    expect(canUndo([...next, row('again', 'BBB', 1)], snap)).toBe(false);
  });

  it('ignores a company name arriving from a quote refresh', () => {
    const next = applyTrade(start, 'AAA', 'Test', 5, 20, 'new');
    const snap = snapshotChange(start, next);
    expect(canUndo(next.map(r => (r.id === 'a' ? { ...r, name: 'Fake Co' } : r)), snap)).toBe(true);
  });
});

describe('undo of a rename', () => {
  const rename = (rows: Holding[]) => rows.map(r => ({ ...r, account: 'Taxable' }));

  it('moves every row back to the old account', () => {
    const next = rename(start);
    const snap = snapshotChange(start, next);
    expect(canUndo(next, snap)).toBe(true);
    expect(undoChange(next, snap)).toEqual(expect.arrayContaining(start));
    expect(undoChange(next, snap)).toHaveLength(start.length);
  });

  it('refuses after the renamed account was edited', () => {
    const next = rename(start);
    const snap = snapshotChange(start, next);
    expect(canUndo(upsertHolding(next, 'AAA', 'Taxable', { shares: 99 }, 'x'), snap)).toBe(false);
  });

  it('refuses when a holding was added under the old name', () => {
    const next = rename(start);
    const snap = snapshotChange(start, next);
    expect(canUndo([...next, row('late', 'AAA', 1)], snap)).toBe(false);
  });
});

describe('upsertHolding', () => {
  it('patches an existing row and creates a missing one', () => {
    expect(upsertHolding(start, 'aaa', 'Test', { shares: 2 }, 'x')[1].shares).toBe(2);
    const added = upsertHolding(start, 'cash', 'Other', { shares: 50 }, 'x').at(-1)!;
    expect(added).toMatchObject({ id: 'x', ticker: 'CASH', assetType: 'cash', lastPrice: 1, shares: 50 });
  });
});
