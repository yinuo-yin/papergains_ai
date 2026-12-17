import { describe, it, expect } from 'vitest';
import { parseFinnhubRequest, cacheControlFor, finnhubSearch } from './_finnhubRequest';

describe('parseFinnhubRequest', () => {
  it('accepts a quote and uppercases the symbol', () => {
    const r = parseFinnhubRequest({ endpoint: 'quote', symbol: 'aapl' });
    expect(r).toMatchObject({ ok: true, endpoint: 'quote' });
    if (r.ok) expect(r.search.toString()).toBe('symbol=AAPL');
  });

  it('accepts dotted and dashed tickers', () => {
    expect(parseFinnhubRequest({ endpoint: 'profile', symbol: 'BRK.B' }).ok).toBe(true);
    expect(parseFinnhubRequest({ endpoint: 'profile', symbol: 'BTC-USD' }).ok).toBe(true);
  });

  it('rejects endpoints that are not on the list', () => {
    expect(parseFinnhubRequest({ endpoint: 'stock/insider-transactions', symbol: 'AAPL' }).ok).toBe(false);
    expect(parseFinnhubRequest({ endpoint: 'toString', symbol: 'AAPL' }).ok).toBe(false);
    expect(parseFinnhubRequest({ symbol: 'AAPL' }).ok).toBe(false);
  });

  it('rejects malformed or missing tickers', () => {
    for (const symbol of ['', 'AA PL', 'AAPL&token=x', '../etc', 'A'.repeat(13)]) {
      expect(parseFinnhubRequest({ endpoint: 'quote', symbol }).ok).toBe(false);
    }
    expect(parseFinnhubRequest({ endpoint: 'quote' }).ok).toBe(false);
    expect(parseFinnhubRequest({ endpoint: 'quote', symbol: ['A', 'B'] }).ok).toBe(false);
  });

  it('requires valid YYYY-MM-DD dates for the calendar', () => {
    const base = { endpoint: 'calendar', symbol: 'AAPL' };
    const ok = parseFinnhubRequest({ ...base, from: '2026-01-01', to: '2026-04-10' });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.search.get('from')).toBe('2026-01-01');
    expect(parseFinnhubRequest({ ...base, from: '2026-01-01' }).ok).toBe(false);
    expect(parseFinnhubRequest({ ...base, from: '01/01/2026', to: '2026-04-10' }).ok).toBe(false);
  });

  it('drops params the endpoint does not allow, including a caller-supplied token', () => {
    const r = parseFinnhubRequest({ endpoint: 'quote', symbol: 'AAPL', token: 'abc', from: '2026-01-01' });
    if (r.ok) expect(r.search.toString()).toBe('symbol=AAPL');
    else throw new Error('expected ok');
  });

  it('adds the fixed metric param for metrics', () => {
    const r = parseFinnhubRequest({ endpoint: 'metric', symbol: 'AAPL' });
    if (r.ok) expect(r.search.get('metric')).toBe('all');
    else throw new Error('expected ok');
  });
});

describe('finnhubSearch', () => {
  it('keeps only allowed params', () => {
    expect(finnhubSearch('earnings', { symbol: 'AAPL', limit: '99' }).toString()).toBe('symbol=AAPL');
  });
});

describe('cacheControlFor', () => {
  it('caches quotes for a minute and everything else for hours', () => {
    expect(cacheControlFor('quote')).toContain('s-maxage=60,');
    expect(cacheControlFor('calendar')).toContain('s-maxage=21600');
  });

  it('keeps member responses out of shared caches', () => {
    for (const endpoint of ['quote', 'calendar'] as const) {
      const header = cacheControlFor(endpoint, false);
      expect(header).toMatch(/^private, max-age=\d+$/);
      expect(header).not.toMatch(/public|s-maxage/);
    }
  });
});
