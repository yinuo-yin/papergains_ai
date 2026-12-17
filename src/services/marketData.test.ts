import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('finnhubFetch', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let mod: typeof import('./marketData');

  beforeEach(async () => {
    vi.resetModules();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    mod = await import('./marketData');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('uses the site endpoint and never sends the user key', async () => {
    fetchMock.mockResolvedValue(json({ c: 1 }));
    const res = await mod.finnhubFetch('quote', { symbol: 'AAPL' }, 'mine');
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/finnhub?endpoint=quote&symbol=AAPL');
    expect(mod.siteHasNoKey()).toBe(false);
  });

  it('falls back to the user key on no-site-key and remembers it', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ error: 'no-site-key' }, 503))
      .mockResolvedValue(json({ c: 1 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await mod.finnhubFetch('metric', { symbol: 'AAPL' }, 'mine');
    expect(fetchMock.mock.calls[1][0]).toBe('https://finnhub.io/api/v1/stock/metric?metric=all&symbol=AAPL&token=mine');
    expect(mod.siteHasNoKey()).toBe(true);

    await mod.finnhubFetch('quote', { symbol: 'MSFT' }, 'mine');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toContain('finnhub.io');
  });

  it('treats a 404 or an HTML page as no site key (local dev)', async () => {
    fetchMock.mockResolvedValueOnce(new Response('nope', { status: 404 }));
    await expect(mod.finnhubFetch('quote', { symbol: 'AAPL' }, null)).rejects.toBeInstanceOf(mod.NoKeyError);
    expect(mod.siteHasNoKey()).toBe(true);
  });

  it('treats an OK non-JSON response as no site key', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    await expect(mod.finnhubFetch('quote', { symbol: 'AAPL' }, null)).rejects.toBeInstanceOf(mod.NoKeyError);
  });

  it('does not mark the site keyless for a JSON 404 or 502 from the function', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Finnhub returned 404' }, 404));
    expect((await mod.finnhubFetch('calendar', { symbol: 'AAPL' }, null)).status).toBe(404);
    expect(mod.siteHasNoKey()).toBe(false);
    fetchMock.mockResolvedValue(json({ error: 'Finnhub returned 404' }, 502));
    expect((await mod.finnhubFetch('calendar', { symbol: 'AAPL' }, null)).status).toBe(502);
    expect(mod.siteHasNoKey()).toBe(false);
  });

  it('does not latch no when a non-JSON page follows a good JSON answer', async () => {
    const html = () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
    fetchMock.mockResolvedValueOnce(json({ c: 1 })).mockResolvedValueOnce(html());
    await mod.finnhubFetch('quote', { symbol: 'AAPL' }, null);
    await expect(mod.finnhubFetch('quote', { symbol: 'MSFT' }, null)).rejects.not.toBeInstanceOf(mod.NoKeyError);
    expect(mod.siteHasNoKey()).toBe(false);
  });

  it('latches no and warns once for a non-JSON page before any JSON answer', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    await expect(mod.finnhubFetch('quote', { symbol: 'AAPL' }, null)).rejects.toBeInstanceOf(mod.NoKeyError);
    await expect(mod.finnhubFetch('quote', { symbol: 'AAPL' }, null)).rejects.toBeInstanceOf(mod.NoKeyError);
    expect(mod.siteHasNoKey()).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('passes site errors such as 429 through without switching to the user key', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Finnhub returned 429' }, 429));
    const res = await mod.finnhubFetch('quote', { symbol: 'AAPL' }, 'mine');
    expect(res.status).toBe(429);
    expect(mod.siteHasNoKey()).toBe(false);
  });
});

describe('finnhubFetch sign-in', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.resetModules(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('turns a 401 sign-in-required into SignInRequiredError (not the own-key prompt) and clears on success', async () => {
    const mod = await import('./marketData');
    fetchMock.mockResolvedValueOnce(json({ error: 'sign-in-required' }, 401));
    await expect(mod.finnhubFetch('quote', { symbol: 'TSLA' }, null)).rejects.toBeInstanceOf(mod.SignInRequiredError);
    expect(mod.needsSignIn()).toBe(true);
    expect(mod.siteHasNoKey()).toBe(false);

    fetchMock.mockResolvedValueOnce(json({ c: 1 }));
    await mod.finnhubFetch('quote', { symbol: 'TSLA' }, null);
    expect(mod.needsSignIn()).toBe(false);
  });

  it('uses the own key when the site asks for sign-in', async () => {
    const mod = await import('./marketData');
    fetchMock.mockResolvedValueOnce(json({ error: 'sign-in-required' }, 401)).mockResolvedValueOnce(json({ c: 1 }));
    await mod.finnhubFetch('quote', { symbol: 'TSLA' }, 'mine');
    expect(fetchMock.mock.calls[1][0]).toBe('https://finnhub.io/api/v1/quote?symbol=TSLA&token=mine');
  });
});
