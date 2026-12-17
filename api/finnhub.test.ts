import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from './finnhub';

function run(query: Record<string, string>) {
  const out = { status: 200, body: undefined as unknown, headers: {} as Record<string, string> };
  const res = {
    status(code: number) { out.status = code; return res; },
    setHeader(k: string, v: string) { out.headers[k] = v; },
    json(b: unknown) { out.body = b; return res; },
  };
  return handler({ query, headers: {} } as never, res as never).then(() => out);
}

describe('/api/finnhub handler', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset(); vi.stubEnv('FINNHUB_API_KEY', 'sekret'); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('answers 503 no-site-key when the env var is unset', async () => {
    vi.stubEnv('FINNHUB_API_KEY', '');
    expect(await run({ endpoint: 'quote', symbol: 'AAPL' })).toMatchObject({ status: 503, body: { error: 'no-site-key' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects bad requests with 400 before calling Finnhub', async () => {
    expect((await run({ endpoint: 'candle', symbol: 'AAPL' })).status).toBe(400);
    expect((await run({ endpoint: 'quote', symbol: 'AAPL&token=x' })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adds the server key upstream, sets the cache header and does not echo the key', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ c: 1 }), { status: 200 }));
    const out = await run({ endpoint: 'quote', symbol: 'aapl', token: 'evil' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://finnhub.io/api/v1/quote?symbol=AAPL&token=sekret');
    expect(out.headers['Cache-Control']).toContain('s-maxage=60');
    expect(JSON.stringify(out)).not.toContain('sekret');
  });

  it('maps upstream 401 to 502 and passes 429 through, without caching or leaking the key', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 })).mockResolvedValueOnce(new Response('{}', { status: 429 }));
    const a = await run({ endpoint: 'quote', symbol: 'AAPL' });
    const b = await run({ endpoint: 'quote', symbol: 'AAPL' });
    expect([a.status, b.status]).toEqual([502, 429]);
    expect(a.headers['Cache-Control']).toBeUndefined();
    expect(JSON.stringify([a, b])).not.toContain('sekret');
  });

  it('maps an upstream 404 to 502 so the client never mistakes it for a missing function', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));
    expect((await run({ endpoint: 'earnings', symbol: 'AAPL' })).status).toBe(502);
  });

  it('answers 502 without leaking the key when the fetch throws', async () => {
    fetchMock.mockRejectedValue(new Error('boom https://finnhub.io/?token=sekret'));
    const out = await run({ endpoint: 'quote', symbol: 'AAPL' });
    expect(out.status).toBe(502);
    expect(JSON.stringify(out)).not.toContain('sekret');
  });

  it('with auth on: 401 for a non-demo ticker without a token, demo tickers stay public, none call Finnhub when refused', async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', 'demo-project');
    expect(await run({ endpoint: 'quote', symbol: 'TSLA' })).toMatchObject({ status: 401, body: { error: 'sign-in-required' } });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ c: 1 }), { status: 200 }));
    const out = await run({ endpoint: 'quote', symbol: 'AAPL' });
    expect(out.status).toBe(200);
    expect(out.headers['Cache-Control']).toContain('public');
  });

  it('pins the calendar window for shared requests so from/to cannot bypass the cache', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    await run({ endpoint: 'calendar', symbol: 'VTI', from: '1999-01-01', to: '2099-01-01' });
    vi.useRealTimers();
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect([url.searchParams.get('from'), url.searchParams.get('to')]).toEqual(['2026-12-07', '2027-03-27']);
  });
});
