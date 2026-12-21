import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadWatchItems, saveWatchItems, clearWatchItems } from './watchlistStorage';
import { loadWatchData, saveWatchData, clearWatchData } from './watchDataStorage';

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  });
});

describe('clearing watch storage (used by Clear all data)', () => {
  it('empties the watchlist and the watch data cache', () => {
    saveWatchItems([{ id: 'w1', ticker: 'ZZZ', addedAt: 1 }]);
    saveWatchData({ ZZZ: { ticker: 'ZZZ', price: 5, changePct: 0, fetchedAt: 1 } });
    clearWatchItems();
    clearWatchData();
    expect(loadWatchItems()).toEqual([]);
    expect(loadWatchData()).toEqual({});
  });
});
