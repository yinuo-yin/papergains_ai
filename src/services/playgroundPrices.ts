// Prices for the playground. Only tickers are sent, through the same routes as the rest of the app.
import { nyDate, type Close, type PriceCache, type Split } from '../engine/playground';
import { loadPlaygroundPrices, savePlaygroundPrices } from '../storage/playgroundStorage';
import { fetchQuotes } from './finnhub';
import { authHeaders } from './marketData';
import type { Quote } from '../types';

/** /api/history reaches back about 14 months unless asked for more. */
const USUAL_DAYS = 400;

export async function fetchHistory(ticker: string, since?: string): Promise<{ closes: Close[]; splits: Split[] } | null> {
  const params = new URLSearchParams({ ticker });
  if (since && Date.now() - Date.parse(since) > USUAL_DAYS * 86_400_000) params.set('from', since);
  try {
    const res = await fetch(`/api/history?${params}`, { headers: await authHeaders() });
    if (!res.ok) return null;
    const { closes, splits } = await res.json() as { closes?: Close[]; splits?: Split[] };
    return closes && splits ? { closes, splits } : null;
  } catch {
    return null;
  }
}

/**
 * New quotes for these tickers, and their daily closes and splits once a day. Returns the updated cache
 * the quotes that arrived now and the tickers whose history did not. Throws NoKeyError when quotes can't be asked for.
 */
export async function updatePrices(tickers: string[], finnhubKey: string | null, since?: string): Promise<{ cache: PriceCache; fresh: Record<string, Quote>; noHistory: string[] }> {
  const day = nyDate(Date.now());
  const stale = tickers.filter(t => loadPlaygroundPrices().history[t]?.day !== day);
  const histories = await Promise.all(stale.map(async t => [t, await fetchHistory(t, since)] as const));
  const keep = () => {
    const cache = loadPlaygroundPrices();
    for (const [t, h] of histories) if (h) cache.history[t] = { day, ...h };
    return cache;
  };
  savePlaygroundPrices(keep());
  const { quotes } = await fetchQuotes(tickers, finnhubKey);
  const cache = keep();
  Object.assign(cache.quotes, quotes);
  savePlaygroundPrices(cache);
  return { cache, fresh: quotes, noHistory: histories.flatMap(([t, h]) => (h ? [] : [t])) };
}
