import type { AnalystTrend, EarningsEvent, EpsQuarter } from '../types';
import { parseCalendar, parseEpsHistory, parseRecommendations } from '../engine/earnings';
import { RateLimiter } from './rateLimiter';

const BASE = 'https://finnhub.io/api/v1';

// Finnhub free tier allows 60 calls/min. Earnings takes at most 45 of them so a quote
// refresh started at the same time still fits.
const limiter = new RateLimiter(45, 60000);

export class FinnhubError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function finnhubGet(path: string, params: Record<string, string>, token: string): Promise<unknown> {
  const qs = new URLSearchParams({ ...params, token }).toString();
  for (let attempt = 0; attempt < 2; attempt++) {
    await limiter.acquire();
    const res = await fetch(`${BASE}${path}?${qs}`);
    if (res.ok) return res.json();
    if (res.status === 429 && attempt === 0) {
      // Someone else used the quota (e.g. a quote refresh). Wait and retry once.
      await new Promise(r => setTimeout(r, 15000));
      continue;
    }
    if (res.status === 401) throw new FinnhubError(401, 'Finnhub rejected the API key');
    if (res.status === 403) throw new FinnhubError(403, `Finnhub plan does not include ${path}`);
    throw new FinnhubError(res.status, `Finnhub ${path} returned ${res.status}`);
  }
  throw new FinnhubError(429, 'Finnhub rate limit reached — try again in a minute');
}

function isoDaysFromToday(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

/** Upcoming (next ~100 days) and just-reported (last ~10 days) earnings for one ticker. */
export async function fetchEarningsCalendar(
  ticker: string,
  token: string,
  today: string,
): Promise<{ next: EarningsEvent | null; last: EarningsEvent | null }> {
  const json = await finnhubGet('/calendar/earnings', {
    from: isoDaysFromToday(today, -10),
    to: isoDaysFromToday(today, 100),
    symbol: ticker,
  }, token);
  return parseCalendar(json, ticker, today);
}

/** Last 4 quarters of EPS actual vs estimate (free tier limit). */
export async function fetchEpsHistory(ticker: string, token: string): Promise<EpsQuarter[]> {
  return parseEpsHistory(await finnhubGet('/stock/earnings', { symbol: ticker }, token));
}

/** Monthly analyst rating counts, newest first. */
export async function fetchAnalystTrends(ticker: string, token: string): Promise<AnalystTrend[]> {
  return parseRecommendations(await finnhubGet('/stock/recommendation', { symbol: ticker }, token));
}
