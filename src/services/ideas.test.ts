import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { IdeaRequest } from '../../api/_ideas';
import { fetchIdeas } from './ideas';
import { clearIdeas, giveIdeasConsent, loadIdeas } from '../storage/ideasStorage';
import { CACHE_KEYS, clearLocalData } from '../storage/vaultBundle';

vi.mock('./marketData', () => ({ authHeaders: async () => ({}) }));

const fetchMock = vi.fn();
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

const body: IdeaRequest = { cashPct: 10, sector: 'best', sectors: [], holdings: [] };
const reply = (value: unknown, status = 200) => async () => new Response(JSON.stringify(value), { status });
const ask = (key = 'AAPL:1') => fetchIdeas(body, '2026-12-23', key);

describe('fetchIdeas', () => {
  it('sends nothing before the notice is accepted', async () => {
    await ask();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves a set, and keeps it when a later try fails', async () => {
    giveIdeasConsent();
    fetchMock.mockImplementation(reply({ ideas: [] }));
    await ask();
    fetchMock.mockImplementation(reply({ error: 'rate-limited', retryAfter: 3600 }, 429));
    await ask('AAPL:2');
    expect(loadIdeas()).toMatchObject({ set: { sector: 'best', ideas: [] }, tried: { key: 'AAPL:2', error: expect.stringContaining("today's 5 sets") } });
  });

  it('makes one call at a time and keeps nothing if cleared meanwhile', async () => {
    giveIdeasConsent();
    fetchMock.mockImplementation(reply({ ideas: [] }));
    const first = ask();
    expect(ask()).toBe(first);
    clearIdeas();
    await first;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(loadIdeas()).toEqual({});
  });

  it('is cleared with the other caches', () => {
    expect(CACHE_KEYS).toContain('pg:me:ideas');
    store.set('pg:me:ideas', '{}');
    clearLocalData();
    expect(store.has('pg:me:ideas')).toBe(false);
  });
});
