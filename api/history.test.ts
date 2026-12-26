import { describe, it, expect, vi, afterEach } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from './history';

afterEach(() => vi.unstubAllGlobals());

const ts = (iso: string) => Date.parse(iso) / 1000;

async function call(query: Record<string, string>) {
  const upstream = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
    chart: { result: [{
      timestamp: [ts('2026-03-02T14:30:00Z'), ts('2026-03-03T14:30:00Z')],
      indicators: { adjclose: [{ adjclose: [9.5, 11] }], quote: [{ close: [10, null] }] },
      events: { splits: { a: { date: ts('2026-03-03T14:30:00Z'), numerator: 4, denominator: 1 } } },
    }] },
  })));
  vi.stubGlobal('fetch', upstream);
  let body: unknown;
  const res = { status: () => res, setHeader: () => res, json: (b: unknown) => { body = b; return res; } };
  await handler({ query, headers: {} } as unknown as VercelRequest, res as unknown as VercelResponse);
  return { body, url: new URL(String(upstream.mock.calls[0][0])) };
}

describe('/api/history', () => {
  it('returns adjusted closes as before, plus plain closes and splits', async () => {
    const { body } = await call({ ticker: 'aaa' });
    expect(body).toEqual({
      ticker: 'AAA',
      data: [{ date: '2026-03-02', adjClose: 9.5 }, { date: '2026-03-03', adjClose: 11 }],
      closes: [{ date: '2026-03-02', close: 10 }],
      splits: [{ date: '2026-03-03', ratio: 4 }],
    });
  });

  it('asks Yahoo for class shares with a dash, and reaches back to an old start date', async () => {
    const { url } = await call({ ticker: 'BRK.B', from: '2020-01-09' });
    expect(url.pathname).toBe('/v8/finance/chart/BRK-B');
    expect(Number(url.searchParams.get('period1'))).toBe(ts('2020-01-02T00:00:00Z'));
  });

  it('keeps the usual window for a recent or malformed date', async () => {
    for (const from of ['nonsense', new Date().toISOString().slice(0, 10)]) {
      const { url } = await call({ ticker: 'AAA', from });
      const days = (Number(url.searchParams.get('period2')) - Number(url.searchParams.get('period1'))) / 86400;
      expect(days).toBe(420);
    }
  });
});
