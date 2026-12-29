import { describe, it, expect, beforeEach, vi } from 'vitest';
import { clearPlayground, loadPlayground, loadPlaygroundPrices, savePlayground, savePlaygroundPrices } from './playgroundStorage';
import { applyBundle, clearLocalData, collectBundle, parseBundle, serializeBundle } from './vaultBundle';
import { buildBuddyContext } from '../engine/buddyContext';
import { buildIdeaRequest } from '../engine/ideas';
import { buildChatRequest } from '../engine/buddyChat';
import { buildSnapshot } from '../engine/calc';
import { SEED_HOLDINGS } from '../data/seed';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});
beforeEach(() => store.clear());

const playground = { at: 1, date: '2026-03-02', cash: 1234.56, voo: 100, trades: [{ at: 2, date: '2026-03-02', ticker: 'ZZZQ', shares: 7.77, price: 3, source: 'own' as const }] };

describe('playground storage', () => {
  it('survives a sync to a second device, without the price cache', () => {
    savePlayground(playground);
    savePlaygroundPrices({ quotes: {}, history: { VOO: { day: 'd', closes: [], splits: [] } } });
    const synced = serializeBundle(collectBundle());
    expect(synced).not.toContain('playground-prices');
    store.clear();
    applyBundle(parseBundle(synced));
    expect(loadPlayground()).toEqual(playground);
    expect(loadPlaygroundPrices()).toEqual({ quotes: {}, history: {} });
  });

  it('opens a vault saved without one', () => {
    savePlayground(playground);
    applyBundle(parseBundle(JSON.stringify({ schema: 1, items: { 'pg:me:username': 'Sam' } })));
    expect(loadPlayground()).toBeNull();
  });

  it('is removed by clearing', () => {
    savePlayground(playground);
    savePlaygroundPrices({ quotes: {}, history: {} });
    clearPlayground();
    expect(store.size).toBe(0);
    savePlayground(playground);
    clearLocalData();
    expect(store.size).toBe(0);
  });
});

describe('AI requests', () => {
  it('are the same with or without a playground', () => {
    const snapshot = buildSnapshot(SEED_HOLDINGS, {});
    const profile = { global: { goal: 'Grow', style: '', rules: '', other: '', updatedAt: 1 }, accounts: {} };
    const requests = () => JSON.stringify([
      buildChatRequest(buildBuddyContext({ profile, accounts: [], viewing: 'all', watchItems: [], buckets: {}, earnings: {}, includeProfile: true, holdings: SEED_HOLDINGS, quotes: {}, watchData: {}, ranges: {}, shareAmounts: true }), [], 'Hi', 'claude'),
      buildIdeaRequest(snapshot.positions, {}, 'best', { profile, accounts: [] }),
    ]);
    const without = requests();
    savePlayground(playground);
    expect(requests()).toBe(without);
  });
});
