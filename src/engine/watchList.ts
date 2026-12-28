// Sums on the watch list with no app dependencies, so the buddy's summary can use them.
import type { WatchData, WatchItem } from '../types';

/** Unique watched tickers you do not hold. A held ticker shows as "Held" and is never fetched. */
export function watchingTickers(items: WatchItem[], held: Set<string>): string[] {
  return [...new Set(items.map(w => w.ticker.toUpperCase()))].filter(t => !held.has(t));
}

/** Where the price sits between the 52-week low (0) and high (1), or null without a usable range. */
export function rangePosition({ price, low52, high52 }: Pick<WatchData, 'price' | 'low52' | 'high52'>): number | null {
  if (low52 == null || high52 == null || high52 <= low52) return null;
  return Math.min(1, Math.max(0, (price - low52) / (high52 - low52)));
}
