import { describe, it, expect, beforeEach, vi } from 'vitest';
import { updateIdeaPrices } from './ideaRecord';
import { fillIdeaLog, loadIdeaLog, loadIdeaPrices } from '../storage/ideaRecordStorage';
import { saveIdeas } from '../storage/ideasStorage';
import { clearLocalData } from '../storage/vaultBundle';
import type { LogEntry } from '../engine/ideaRecord';

vi.mock('./cloudVault', () => ({ getIdToken: async () => null }));
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});
let closes: Record<string, [string, number][]>;
const history = vi.fn(async (url: string) => {
  const list = closes[new URL(url, 'http://x').searchParams.get('ticker')!];
  return list
    ? new Response(JSON.stringify({ closes: list.map(([date, close]) => ({ date, close })), splits: [] }))
    : new Response('{}', { status: 502 });
});
vi.stubGlobal('fetch', history);

const entry = (ticker: string, date = '2026-03-02'): LogEntry => ({ ticker, name: ticker, sector: 'Consumer', kind: 'company', date });
const log = ['A', 'B', 'C', 'D', 'E', 'VOO'].map(t => entry(t));
const asked = () => history.mock.calls.map(c => c[0]);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-03-06T20:00:00Z'), toFake: ['Date'] });
  store.clear();
  history.mockClear();
  closes = Object.fromEntries(log.map(e => [e.ticker, [['2026-03-02', 100], ['2026-03-06', 110]]]));
});

describe('updateIdeaPrices', () => {
  it('asks once a day for each name and VOO once, sending only tickers', async () => {
    await updateIdeaPrices(log);
    await updateIdeaPrices(log);
    expect(asked().sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'VOO'].map(t => `/api/history?ticker=${t}`));
    expect(loadIdeaPrices().E).toMatchObject({ then: 100, now: 110, vooNow: 110, day: '2026-03-06' });
  });

  it('keeps the old row when a refresh fails, and restates both prices after a split', async () => {
    expect(await updateIdeaPrices(log)).toBe(false);
    vi.setSystemTime(new Date('2026-03-09T20:00:00Z'));
    delete closes.A;
    closes.B = [['2026-03-02', 50], ['2026-03-09', 56]];
    expect(await updateIdeaPrices(log)).toBe(true);
    expect(loadIdeaPrices().A).toMatchObject({ now: 110, asOf: '2026-03-06', day: '2026-03-06' });
    expect(loadIdeaPrices().B).toMatchObject({ then: 50, now: 56, day: '2026-03-09' });
  });

  it('asks from the oldest date for an old log, and stops if VOO cannot be loaded', async () => {
    delete closes.VOO;
    await updateIdeaPrices([entry('A', '2024-01-02'), entry('B')]);
    expect(asked()).toEqual(['/api/history?ticker=VOO&from=2024-01-02']);
    expect(loadIdeaPrices()).toEqual({});
  });
});

describe('fillIdeaLog', () => {
  const idea = { ticker: 'KO', name: 'Coca-Cola', sector: 'Consumer', kind: 'company' as const, why: 'w', risk: 'r' };
  const set = (date: string) => ({ set: { at: Date.parse(`${date}T15:00:00Z`), sector: 'best', ideas: [idea] } });

  it('adds the saved sets with their own dates, but nothing for sample data', () => {
    saveIdeas('all', set('2026-03-05'));
    saveIdeas('account:Roth', set('2026-02-20'));
    expect(fillIdeaLog(true)).toBe(false);
    expect(loadIdeaLog()).toEqual([]);
    expect(fillIdeaLog(false)).toBe(true);
    expect(loadIdeaLog().map(e => e.date)).toEqual(['2026-02-20']);
    expect(fillIdeaLog(false)).toBe(false);
    clearLocalData(localStorage);
    expect(loadIdeaLog()).toEqual([]);
  });
});
