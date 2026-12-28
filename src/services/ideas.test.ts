import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { IdeaRequest } from '../../api/_ideas';
import { fetchIdeas, ideaErrorText, renameIdeaScope } from './ideas';
import { setsLeft } from '../engine/ideas';
import { clearIdeas, giveIdeasConsent, loadIdeaAsks, loadIdeas } from '../storage/ideasStorage';
import { CACHE_KEYS, clearLocalData } from '../storage/vaultBundle';
import { loadIdeaLog } from '../storage/ideaRecordStorage';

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
const ask = (key = 'AAPL:1', scope = 'all') => fetchIdeas(body, scope, '2026-12-23', key);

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
    expect(loadIdeas('all')).toMatchObject({ set: { sector: 'best', ideas: [] }, tried: { key: 'AAPL:2', error: { code: 'daily-limit' } } });
    expect(ideaErrorText(loadIdeas('all').tried!.error!)).toContain("today's 5 sets");
  });

  it('makes one call at a time and keeps nothing if cleared meanwhile', async () => {
    giveIdeasConsent();
    fetchMock.mockImplementation(reply({ ideas: [] }));
    const first = ask();
    expect(ask()).toBe(first);
    clearIdeas();
    await first;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(loadIdeas('all')).toEqual({});
  });

  it('saves a set under the new name when the account is renamed meanwhile', async () => {
    giveIdeasConsent();
    fetchMock.mockImplementation(reply({ ideas: [] }));
    const done = ask('AAPL:1', 'account:Old');
    renameIdeaScope('account:Old', 'account:New');
    await done;
    expect(loadIdeas('account:New').set).toBeDefined();
    expect(loadIdeas('account:Old')).toEqual({});
  });

  it('logs the names of a successful set, and sends the same request with or without a log', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-04T02:00:00Z'), toFake: ['Date'] });
    giveIdeasConsent();
    const idea = { ticker: 'KO', name: 'Coca-Cola', sector: 'Consumer', kind: 'company', why: 'w', risk: 'r' };
    fetchMock.mockImplementation(reply({ ideas: [idea] }));
    await ask();
    // Still the day before in New York.
    expect(loadIdeaLog()).toEqual([{ ticker: 'KO', name: 'Coca-Cola', sector: 'Consumer', kind: 'company', date: '2026-03-03' }]);
    vi.setSystemTime(new Date('2026-04-01T15:00:00Z'));
    await ask('AAPL:2');
    expect(loadIdeaLog().map(e => e.date)).toEqual(['2026-03-03']);
    expect(fetchMock.mock.calls[1][1].body).toBe(fetchMock.mock.calls[0][1].body);
    vi.useRealTimers();
  });

  it('keeps each scope apart and counts the sets used', async () => {
    giveIdeasConsent();
    fetchMock.mockImplementation(reply({ ideas: [] }));
    await ask();
    await ask('KO:1', 'account:Roth');
    expect(loadIdeas('all').tried?.key).toBe('AAPL:1');
    expect(loadIdeas('account:Roth').tried?.key).toBe('KO:1');
    expect(loadIdeas('account:Taxable')).toEqual({});
    expect(setsLeft(loadIdeaAsks(), Date.now())).toBe(3);
    fetchMock.mockImplementation(reply({ error: 'rate-limited', retryAfter: 3600 }, 429));
    await ask('KO:2');
    expect(setsLeft(loadIdeaAsks(), Date.now())).toBe(0);
    expect(setsLeft(loadIdeaAsks(), Date.now() + 3601_000)).toBe(5);
  });

  it('reads a set saved before scopes as all accounts', () => {
    store.set('pg:me:ideas', JSON.stringify({ tried: { day: '2026-12-22', key: 'AAPL:1' } }));
    expect(loadIdeas('all').tried?.key).toBe('AAPL:1');
  });

  it('is cleared with the other caches', () => {
    expect(CACHE_KEYS).toContain('pg:me:ideas');
    store.set('pg:me:ideas', '{}');
    clearLocalData();
    expect(store.has('pg:me:ideas')).toBe(false);
  });
});
