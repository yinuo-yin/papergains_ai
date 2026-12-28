import { describe, expect, it } from 'vitest';
import type { Holding } from '../types';
import { cashIn, defaultCashAccount, newCash, parseCash, setCash, cashToInvest } from './cash';
import { canUndo, snapshotChange, undoChange } from './undo';

const line = (id: string, account: string, shares: number, assetType: Holding['assetType'] = 'cash'): Holding =>
  ({ id, ticker: id.toUpperCase(), account, shares, lastPrice: 1, assetType });

describe('parseCash', () => {
  it('reads dollars with a sign and commas', () => {
    expect(parseCash('$1,200.50')).toBe(1200.5);
    expect(parseCash(' .5 ')).toBe(0.5);
    expect(parseCash('0')).toBe(0);
  });
  it('refuses anything else', () => {
    for (const text of ['', '$', '.', '-5', '1.2.3', '12a', '1e3', '1200,50', '1,2,000', ',500', '1,200.5,0']) expect(parseCash(text)).toBeNull();
  });
});

describe('newCash', () => {
  it('sets, adds and takes out', () => {
    expect(newCash(1000, 'set', '$1,200.50')).toBe(1200.5);
    expect(newCash(1000, 'add', '0.1')).toBe(1000.1);
    expect(newCash(1000, 'takeOut', '1,000')).toBe(0);
  });
  it('has nothing to save when empty or unchanged', () => {
    expect(newCash(1000, 'set', '')).toBeNull();
    expect(newCash(1000, 'set', '1000.00')).toBeNull();
    expect(newCash(1000, 'add', '0')).toBeNull();
  });
  it('never goes below zero', () => {
    expect(newCash(1000, 'takeOut', '1000.01')).toBe('tooMuch');
    expect(newCash(1000, 'set', '-1')).toBe('invalid');
  });
});

describe('setCash', () => {
  const holdings = [line('aapl', 'A', 5, 'stock'), line('spaxx', 'A', 100), line('fcash', 'A', 50), line('cash', 'B', 7)];

  it('adds to the first cash line only', () => {
    const next = setCash(holdings, 'A', 180, 'new');
    expect(next.map(h => h.shares)).toEqual([5, 130, 50, 7]);
  });
  it('takes from the lines in order', () => {
    const next = setCash(holdings, 'A', 20, 'new');
    expect(next.map(h => h.shares)).toEqual([5, 0, 20, 7]);
    expect(cashIn(next, 'A')).toBe(20);
  });
  it('creates a CASH line where there is none', () => {
    expect(setCash(holdings, 'C', 25, 'new').at(-1)).toEqual({ id: 'new', ticker: 'CASH', account: 'C', shares: 25, lastPrice: 1, assetType: 'cash' });
  });
});

describe('undoing a cash change', () => {
  const holdings = [line('spaxx', 'A', 100), line('fcash', 'A', 50), line('cash', 'B', 7)];

  it('puts every touched line back, and drops a line it created', () => {
    for (const next of [setCash(holdings, 'A', 20, 'new'), setCash(holdings, 'C', 25, 'new')]) {
      const change = snapshotChange(holdings, next);
      expect(canUndo(next, change)).toBe(true);
      expect(undoChange(next, change)).toEqual(expect.arrayContaining(holdings));
      expect(undoChange(next, change)).toHaveLength(holdings.length);
    }
  });
});

describe('defaultCashAccount', () => {
  const holdings = [line('aapl', 'A', 5, 'stock'), line('cash', 'B', 7)];
  it('prefers the viewed account, then one with cash, then the first', () => {
    expect(defaultCashAccount(holdings, ['A', 'B'], 'A')).toBe('A');
    expect(defaultCashAccount(holdings, ['A', 'B'], 'all')).toBe('B');
    expect(defaultCashAccount([], ['A', 'B'], 'all')).toBe('A');
  });
});

describe('cashToInvest', () => {
  it('reads a flat amount or a share of the cash', () => {
    expect(cashToInvest('1,500', 'flat', 1000)).toBe(1500);
    expect(cashToInvest('25', 'pct', 1000)).toBe(250);
    expect(cashToInvest('100', 'pct', 1000)).toBe(1000);
    expect(cashToInvest(' ', 'flat', 1000)).toBeNull();
  });

  it('refuses text and more than 100%', () => {
    expect(cashToInvest('abc', 'flat', 1000)).toBe('invalid');
    expect(cashToInvest('101', 'pct', 1000)).toBe('over100');
  });
});
