import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorize } from './_auth.js';

const round4 = (v: number) => Math.round(v * 10000) / 10000;
const newYork = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const newYorkDate = (seconds: number) => newYork.format(seconds * 1000);

/**
 * GET /api/history?ticker=AAPL
 *
 * Proxies Yahoo Finance chart API to return ~1 year of split+dividend-adjusted
 * daily closes, plus plain (split-adjusted only) closes and stock splits for the playground.
 * `&from=YYYY-MM-DD` reaches further back than the usual window. Needed because Yahoo Finance blocks direct browser requests (CORS).
 *
 * Needs a member's `Authorization: Bearer <Firebase ID token>` except for demo tickers (see _auth.ts).
 *
 * Returns: { ticker, data: [{ date: "YYYY-MM-DD", adjClose }], closes: [{ date, close }], splits: [{ date, ratio }] }
 * `closes` and `splits` use New York dates.
 * Errors:  { error: string }
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { ticker, from: since } = req.query;

  if (!ticker || typeof ticker !== 'string') {
    return res.status(400).json({ error: 'ticker query param required' });
  }

  const clean = ticker.toUpperCase().replace(/[^A-Z0-9.-]/g, '');
  if (!clean) return res.status(400).json({ error: 'invalid ticker' });

  const access = await authorize(req, clean);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  // ~14 months of daily data — enough for 6-month rolling window + 50-day SMA
  const to   = Math.floor(Date.now() / 1000);
  const usual = to - 60 * 60 * 24 * 420;
  // A week early, so there is a close on or before the asked date.
  const asked = typeof since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(since) ? Date.parse(since) / 1000 - 60 * 60 * 24 * 7 : NaN;
  const from = asked >= 0 && asked < usual ? asked : usual;
  // Yahoo writes class shares with a dash (BRK-B).
  const symbol = clean.replace(/\.([ABC])$/, '-$1');

  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?period1=${from}&period2=${to}&interval=1d&events=div,splits`;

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
            quote?: Array<{ close?: (number | null)[] }>;
          };
          events?: { splits?: Record<string, { date: number; numerator: number; denominator: number }> };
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
      data.push({ date, adjClose: round4(adj) });
    }

    // Sort ascending by date
    data.sort((a, b) => a.date.localeCompare(b.date));

    const rawCloses = result.indicators?.quote?.[0]?.close ?? [];
    const closes = timestamps
      .flatMap((ts, i) => {
        const close = rawCloses[i];
        return close == null || isNaN(close) ? [] : [{ date: newYorkDate(ts), close: round4(close) }];
      })
      .sort((a, b) => a.date.localeCompare(b.date));
    const splits = Object.values(result.events?.splits ?? {})
      .filter(s => s.numerator > 0 && s.denominator > 0)
      .map(s => ({ date: newYorkDate(s.date), ratio: s.numerator / s.denominator }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Demo tickers: Vercel edge for 1 hour, stale-while-revalidate for 4. Member data stays out of the shared cache.
    res.setHeader('Cache-Control', access.shared ? 's-maxage=3600, stale-while-revalidate=14400' : 'private, max-age=3600');
    return res.json({ ticker: clean, data, closes, splits });

  } catch (err) {
    return res.status(502).json({ error: String(err) });
  }
}
