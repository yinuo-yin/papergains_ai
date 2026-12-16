import type { Holding, Quote } from '../types';
import { isCashTicker } from '../services/finnhub';

export const QUOTE_MAX_AGE_MS = 15 * 60 * 1000;

/** Tickers held with no quote yet, or a quote older than the max age. Cash never needs one. */
export function tickersNeedingQuotes(
  holdings: Holding[],
  quotes: Record<string, Quote>,
  now: number,
): string[] {
  const tickers = holdings
    .filter(h => h.assetType !== 'cash' && !isCashTicker(h.ticker))
    .map(h => h.ticker.toUpperCase());
  return [...new Set(tickers)].filter(t => {
    const q = quotes[t];
    return !q || now - q.asOf > QUOTE_MAX_AGE_MS;
  });
}
