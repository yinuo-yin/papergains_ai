import type { Quote } from '../types';

const BASE = 'https://finnhub.io/api/v1';

// Tickers that don't have market quotes — always $1, 0% change
const CASH_TICKERS = new Set(['SPAXX', 'FCASH', 'FDRXX', 'FZFXX', 'CORE', 'CASH']);

export function isCashTicker(ticker: string): boolean {
  return CASH_TICKERS.has(ticker.toUpperCase().replace(/\*+$/, ''));
}

interface FinnhubQuoteResponse {
  c: number;   // current price
  dp: number;  // percent change
  t: number;   // timestamp (unix seconds)
}

async function fetchOne(ticker: string, token: string): Promise<Quote | null> {
  try {
    const res = await fetch(
      `${BASE}/quote?symbol=${encodeURIComponent(ticker)}&token=${encodeURIComponent(token)}`,
    );
    if (!res.ok) return null;
    const d = await res.json() as FinnhubQuoteResponse;
    if (!d.c || d.c === 0) return null;  // Finnhub returns c=0 for unknown/invalid tickers
    return {
      ticker: ticker.toUpperCase(),
      price: d.c,
      changePct: d.dp ?? 0,
      asOf: d.t ? d.t * 1000 : Date.now(),
    };
  } catch {
    return null;
  }
}

async function fetchProfile(ticker: string, token: string): Promise<string | null> {
  try {
    const res = await fetch(
      `${BASE}/stock/profile2?symbol=${encodeURIComponent(ticker)}&token=${encodeURIComponent(token)}`,
    );
    if (!res.ok) return null;
    const d = await res.json() as { name?: string };
    return d.name || null;
  } catch {
    return null;
  }
}

/** Fetch company display names for a list of tickers. Only fetches non-cash tickers. */
export async function fetchCompanyNames(
  tickers: string[],
  token: string,
): Promise<Record<string, string>> {
  const unique = [...new Set(tickers.map(t => t.toUpperCase()))].filter(t => !isCashTicker(t));
  const results = await Promise.all(unique.map(t => fetchProfile(t, token)));
  const names: Record<string, string> = {};
  unique.forEach((t, i) => { if (results[i]) names[t] = results[i]!; });
  return names;
}

/** Fetch 52-week high for a ticker (fallback when no price history is available). */
export async function fetch52WeekHigh(
  ticker: string,
  token: string,
): Promise<number | null> {
  try {
    const res = await fetch(
      `${BASE}/stock/metric?symbol=${encodeURIComponent(ticker)}&metric=all&token=${encodeURIComponent(token)}`,
    );
    if (!res.ok) return null;
    const d = await res.json() as { metric?: { '52WeekHigh'?: number } };
    return d.metric?.['52WeekHigh'] ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetch next earnings date for a ticker.
 * Returns ISO date string (YYYY-MM-DD) or null if none found within ~90 days.
 */
export async function fetchNextEarningsDate(
  ticker: string,
  token: string,
): Promise<string | null> {
  try {
    const from = new Date().toISOString().split('T')[0];
    const to   = new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];
    const res  = await fetch(
      `${BASE}/calendar/earnings?from=${from}&to=${to}&symbol=${encodeURIComponent(ticker)}&token=${encodeURIComponent(token)}`,
    );
    if (!res.ok) return null;
    const d = await res.json() as {
      earningsCalendar?: Array<{ date: string; symbol: string }>;
    };
    const entries = d.earningsCalendar ?? [];
    const match = entries.find(e => e.symbol?.toUpperCase() === ticker.toUpperCase());
    return match?.date ?? null;
  } catch {
    return null;
  }
}

export async function fetchQuotes(
  tickers: string[],
  token: string,
): Promise<{ quotes: Record<string, Quote>; failed: string[] }> {
  const unique = [...new Set(tickers.map(t => t.toUpperCase()))].filter(
    t => !isCashTicker(t),
  );

  // Parallel fetch — free tier allows 60 req/min; a typical portfolio of ~20 tickers is well within limits
  const results = await Promise.all(unique.map(t => fetchOne(t, token)));

  const quotes: Record<string, Quote> = {};
  const failed: string[] = [];
  unique.forEach((t, i) => {
    if (results[i]) quotes[t] = results[i]!;
    else failed.push(t);
  });

  return { quotes, failed };
}
