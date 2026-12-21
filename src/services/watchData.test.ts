import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RateLimiter } from './rateLimiter';

vi.mock('./marketData', async () => {
  class NoKeyError extends Error {}
  class SignInRequiredError extends NoKeyError {}
  return { finnhubFetch: vi.fn(), needsSignIn: vi.fn(() => false), NoKeyError, SignInRequiredError };
});

import { finnhubFetch, needsSignIn, SignInRequiredError } from './marketData';
import { fetchWatchData } from './watchData';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (endpoint: string) =>
  endpoint === 'quote' ? json({ c: 50, dp: 1.5 })
  : endpoint === 'metric' ? json({ metric: { '52WeekHigh': 60, '52WeekLow': 40 } })
  : json({ name: 'Fake Co' });

/** Fake clock: sleeping moves time, so the limiter's waits are visible as stamps. */
function fakeLimiter(max = 20) {
  let t = 0;
  return { limiter: new RateLimiter(max, 60_000, () => t, async ms => { t += ms; }), now: () => t };
}

describe('fetchWatchData', () => {
  beforeEach(() => { vi.mocked(finnhubFetch).mockReset(); vi.mocked(needsSignIn).mockReturnValue(false); });

  it('loads quote, 52-week range and name for each ticker', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async e => answer(e));
    const r = await fetchWatchData(['ZZZ'], {}, null, undefined, fakeLimiter().limiter);
    expect(r.data.ZZZ).toMatchObject({ price: 50, changePct: 1.5, low52: 40, high52: 60, name: 'Fake Co' });
  });

  it('does not refetch a stored company name', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async e => answer(e));
    const known = { ZZZ: { ticker: 'ZZZ', name: 'Kept', price: 1, changePct: 0, fetchedAt: 0 } };
    const r = await fetchWatchData(['ZZZ'], known, null, undefined, fakeLimiter().limiter);
    expect(r.data.ZZZ.name).toBe('Kept');
    expect(vi.mocked(finnhubFetch).mock.calls.map(c => c[0])).toEqual(['quote', 'metric']);
  });

  it('works in batches of 5 and reports progress', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async e => answer(e));
    const done: number[] = [];
    const tickers = Array.from({ length: 12 }, (_, i) => `T${i}`);
    await fetchWatchData(tickers, {}, null, d => done.push(d), fakeLimiter().limiter);
    expect(done).toEqual([5, 10, 12]);
  });

  it('never makes more than 20 calls in any minute', async () => {
    const { limiter, now } = fakeLimiter();
    const stamps: number[] = [];
    vi.mocked(finnhubFetch).mockImplementation(async e => { stamps.push(now()); return answer(e); });
    await fetchWatchData(Array.from({ length: 15 }, (_, i) => `T${i}`), {}, null, undefined, limiter);
    expect(stamps.length).toBe(45);
    for (const s of stamps) expect(stamps.filter(x => x > s - 60_000 && x <= s).length).toBeLessThanOrEqual(20);
  });

  it('stops at a 429 without retrying and flags it', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async () => json({}, 429));
    const tickers = Array.from({ length: 12 }, (_, i) => `T${i}`);
    const r = await fetchWatchData(tickers, {}, null, undefined, fakeLimiter().limiter);
    expect(r.rateLimited).toBe(true);
    expect(vi.mocked(finnhubFetch).mock.calls.length).toBe(5);
  });

  it('marks sign-in tickers but still loads the others', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async (e, p) => {
      if (p.symbol === 'ZZZ') throw new SignInRequiredError();
      return answer(e);
    });
    const r = await fetchWatchData(['KO', 'ZZZ'], {}, null, undefined, fakeLimiter().limiter);
    expect(r.signInTickers).toEqual(['ZZZ']);
    expect(Object.keys(r.data)).toEqual(['KO']);
    expect(r.failed).toEqual([]);
  });

  it('makes no call for non-demo tickers once signed out is known, but still loads demo ones', async () => {
    vi.mocked(needsSignIn).mockReturnValue(true);
    vi.mocked(finnhubFetch).mockImplementation(async e => answer(e));
    const r = await fetchWatchData(['ZZZ', 'KO', 'YYY'], {}, null, undefined, fakeLimiter().limiter);
    expect(r.signInTickers).toEqual(['ZZZ', 'YYY']);
    expect(Object.keys(r.data)).toEqual(['KO']);
    expect(vi.mocked(finnhubFetch).mock.calls.every(c => c[1].symbol === 'KO')).toBe(true);
  });

  it('reports a ticker with no quote as failed', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async () => json({ c: 0 }));
    const r = await fetchWatchData(['NOPE'], {}, null, undefined, fakeLimiter().limiter);
    expect(r.failed).toEqual(['NOPE']);
  });
});
