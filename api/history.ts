import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorize } from './_auth.js';

/**
 * GET /api/history?ticker=AAPL
 *
 * Proxies Yahoo Finance chart API to return ~1 year of split+dividend-adjusted
 * daily closes. Needed because Yahoo Finance blocks direct browser requests (CORS).
 *
 * Needs a member's `Authorization: Bearer <Firebase ID token>` except for demo tickers (see _auth.ts).
 *
 * Returns: { ticker, data: [{ date: "YYYY-MM-DD", adjClose: number }] }
 * Errors:  { error: string }
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { ticker } = req.query;

  if (!ticker || typeof ticker !== 'string') {
    return res.status(400).json({ error: 'ticker query param required' });
  }

  const clean = ticker.toUpperCase().replace(/[^A-Z0-9.-]/g, '');
  if (!clean) return res.status(400).json({ error: 'invalid ticker' });

  const access = await authorize(req, clean);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  // ~14 months of daily data — enough for 6-month rolling window + 50-day SMA
  const to   = Math.floor(Date.now() / 1000);
  const from = to - 60 * 60 * 24 * 420;

  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(clean)}` +
    `?period1=${from}&period2=${to}&interval=1d&events=adjsplit`;

  try {
    const upstream = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });

    if (!upstream.ok) {
      return res.status(502).json({ error: `Yahoo Finance returned ${upstream.status}` });
    }

    const json = await upstream.json() as {
      chart: {
        result?: Array<{
          timestamp: number[];
          indicators: {
            adjclose: Array<{ adjclose: number[] }>;
          };
        }>;
        error?: { code: string; description: string };
      };
    };

    if (json.chart.error || !json.chart.result?.length) {
      return res.status(404).json({ error: `No data for ${clean}` });
    }

    const result    = json.chart.result[0];
    const timestamps = result.timestamp ?? [];
    const adjCloses  = result.indicators?.adjclose?.[0]?.adjclose ?? [];

    const data: { date: string; adjClose: number }[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const adj = adjCloses[i];
      if (adj == null || isNaN(adj)) continue;
      const date = new Date(timestamps[i] * 1000).toISOString().split('T')[0];
      data.push({ date, adjClose: Math.round(adj * 10000) / 10000 });
    }

    // Sort ascending by date
    data.sort((a, b) => a.date.localeCompare(b.date));

    // Demo tickers: Vercel edge for 1 hour, stale-while-revalidate for 4. Member data stays out of the shared cache.
    res.setHeader('Cache-Control', access.shared ? 's-maxage=3600, stale-while-revalidate=14400' : 'private, max-age=3600');
    return res.json({ ticker: clean, data });

  } catch (err) {
    return res.status(502).json({ error: String(err) });
  }
}
