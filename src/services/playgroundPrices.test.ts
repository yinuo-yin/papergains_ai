import { describe, it, expect, beforeEach, vi } from 'vitest';
import { updatePrices } from './playgroundPrices';

vi.mock('./cloudVault', () => ({ getIdToken: async () => null }));
const quotes = vi.fn();
vi.mock('./finnhub', () => ({ fetchQuotes: (...a: unknown[]) => quotes(...a) }));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});
const history = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ closes: [{ date: '2026-03-02', close: 5 }], splits: [] })));
vi.stubGlobal('fetch', history);

beforeEach(() => {
  store.clear();
  history.mockClear();
  quotes.mockReset().mockResolvedValue({ quotes: { VOO: { ticker: 'VOO', price: 9, changePct: 0, asOf: 1 } }, failed: [] });
});

describe('updatePrices', () => {
  it('fetches history once a day and quotes every time, sending only the ticker', async () => {
    await updatePrices(['VOO'], null);
    const { cache, fresh } = await updatePrices(['VOO'], null);
    expect(history).toHaveBeenCalledTimes(1);
    expect(history.mock.calls[0][0]).toBe('/api/history?ticker=VOO');
    expect(quotes).toHaveBeenCalledTimes(2);
    expect(cache.history.VOO.closes).toHaveLength(1);
    expect(fresh.VOO.price).toBe(9);
  });

  it('asks from the start date only for an old playground', async () => {
    await updatePrices(['VOO'], null, '2020-01-02');
    expect(history.mock.calls[0][0]).toBe('/api/history?ticker=VOO&from=2020-01-02');
  });

  it('names the tickers whose history did not load', async () => {
    history.mockResolvedValueOnce(new Response('', { status: 502 }));
    expect((await updatePrices(['VOO'], null)).noHistory).toEqual(['VOO']);
    expect((await updatePrices(['VOO'], null)).noHistory).toEqual([]);
  });

  it('keeps the last quote and history when a fetch fails', async () => {
    await updatePrices(['VOO'], null);
    quotes.mockResolvedValue({ quotes: {}, failed: ['VOO'] });
    const { cache, fresh } = await updatePrices(['VOO'], null);
    expect(fresh).toEqual({});
    expect(cache.quotes.VOO.price).toBe(9);
  });
});
