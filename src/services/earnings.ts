import type { AnalystTrend, EarningsEvent, EpsQuarter } from '../types';
import { parseCalendar, parseEpsHistory, parseRecommendations } from '../engine/earnings';
import { parseMetrics, type Metrics } from '../engine/snapshot';
import { RateLimiter } from './rateLimiter';
import { finnhubFetch, NoKeyError } from './marketData';
import { watchLimiter } from './watchData';
import type { FinnhubEndpoint } from '../../api/_finnhubRequest';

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

/** `watch` calls use the watch-only limiter and never retry a 429: they stop and say so. */
async function finnhubGet(endpoint: FinnhubEndpoint, params: Record<string, string>, token: string | null, watch: boolean): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    await (watch ? watchLimiter : limiter).acquire();
    const res = await finnhubFetch(endpoint, params, token);
    if (res.ok) return res.json();
    if (res.status === 429 && watch) throw new FinnhubError(429, 'Finnhub is busy, try again in a minute.');
    if (res.status === 429 && attempt === 0) {
      // Someone else used the quota (e.g. a quote refresh). Wait and retry once.
      await new Promise(r => setTimeout(r, 15000));
      continue;
    }
    if (res.status === 401) throw new FinnhubError(401, 'Finnhub rejected the API key');
    if (res.status === 403) throw new FinnhubError(403, `Finnhub plan does not include ${endpoint} data`);
    throw new FinnhubError(res.status, `Finnhub ${endpoint} returned ${res.status}`);
  }
  throw new FinnhubError(429, 'Finnhub rate limit reached — try again in a minute');
}

/** A short message for a failed on-demand load. */
export function loadErrorMessage(err: unknown): string {
  if (err instanceof NoKeyError) return err.message;
  if (err instanceof FinnhubError && err.status === 429) return 'Finnhub is busy, try again in a minute.';
  return 'Couldn’t load from Finnhub.';
}

function isoDaysFromToday(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

/** Upcoming (next ~100 days) and just-reported (last ~10 days) earnings for one ticker. */
export async function fetchEarningsCalendar(
  ticker: string,
  token: string | null,
  today: string,
  watch = false,
): Promise<{ next: EarningsEvent | null; last: EarningsEvent | null }> {
  const json = await finnhubGet('calendar', {
    from: isoDaysFromToday(today, -10),
    to: isoDaysFromToday(today, 100),
    symbol: ticker,
  }, token, watch);
  return parseCalendar(json, ticker, today);
}

/** Last 4 quarters of EPS actual vs estimate (free tier limit). */
export async function fetchEpsHistory(ticker: string, token: string | null, watch = false): Promise<EpsQuarter[]> {
  return parseEpsHistory(await finnhubGet('earnings', { symbol: ticker }, token, watch));
}

/** Monthly analyst rating counts, newest first. */
export async function fetchAnalystTrends(ticker: string, token: string | null, watch = false): Promise<AnalystTrend[]> {
  return parseRecommendations(await finnhubGet('recommendation', { symbol: ticker }, token, watch));
}

/** Growth, margin and valuation figures for one company. */
export async function fetchMetrics(ticker: string, token: string | null): Promise<Metrics> {
  return parseMetrics(await finnhubGet('metric', { symbol: ticker }, token, false));
}

/** Finnhub's industry for one company, or null when it has none. */
export async function fetchIndustry(ticker: string, token: string | null): Promise<string | null> {
  const json = await finnhubGet('profile', { symbol: ticker }, token, false) as { finnhubIndustry?: unknown } | null;
  return typeof json?.finnhubIndustry === 'string' && json.finnhubIndustry ? json.finnhubIndustry : null;
}
