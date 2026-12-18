import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadHoldings, saveHoldings, saveQuotes, saveDryPowder } from './portfolioStorage';
import type { Holding, Quote } from '../types';

const KEY = 'pg:me:portfolio';
const holding = { account: 'Z1', ticker: 'AAPL', shares: 1 } as unknown as Holding;
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  vi.useFakeTimers();
  vi.setSystemTime(1000);
});

describe('portfolioStorage timestamps', () => {
  it('saving unchanged holdings (a reload) leaves the stored string identical', () => {
    saveHoldings([holding]);
    const before = store.get(KEY);
    vi.setSystemTime(2000);
    saveHoldings(loadHoldings());
    expect(store.get(KEY)).toBe(before);
  });

  it('stamps updatedAt when holdings really change', () => {
    saveHoldings([holding]);
    vi.setSystemTime(2000);
    saveHoldings([{ ...holding, shares: 2 }]);
    expect(JSON.parse(store.get(KEY)!).updatedAt).toBe(2000);
  });

  it('saveQuotes and saveDryPowder keep updatedAt', () => {
    saveHoldings([holding]);
    vi.setSystemTime(2000);
    saveQuotes({ AAPL: { price: 5 } as unknown as Quote });
    saveDryPowder({ Z1: 10 });
    const saved = JSON.parse(store.get(KEY)!);
    expect(saved.updatedAt).toBe(1000);
    expect(saved.dryPowder).toEqual({ Z1: 10 });
  });
});
