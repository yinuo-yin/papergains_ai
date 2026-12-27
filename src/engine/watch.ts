import type { HoldingBucket, PositionSignal, PricePoint, SignalConfig, WatchData, WatchItem } from '../types';
import { computeSignal } from './signals';
import { isTicker } from './typedTrades';
import { QUOTE_MAX_AGE_MS } from './quotes';
import { t } from '../i18n';

export const WATCH_CAP = 15;
export const WATCH_BATCH_SIZE = 5;

export const canAddWatch = (items: WatchItem[]): boolean => items.length < WATCH_CAP;

/** Why a typed ticker cannot be watched, or null. */
export function watchRefusal(ticker: string, held: Set<string>, items: WatchItem[]): 'bad' | 'held' | 'watched' | null {
  if (!isTicker(ticker)) return 'bad';
  if (held.has(ticker)) return 'held';
  return items.some(w => w.ticker.toUpperCase() === ticker) ? 'watched' : null;
}

/** Unique watched tickers you do not hold. A held ticker shows as "Held" and is never fetched. */
export function watchingTickers(items: WatchItem[], held: Set<string>): string[] {
  return [...new Set(items.map(w => w.ticker.toUpperCase()))].filter(t => !held.has(t));
}

/** Tickers with no cached data, or data older than the quote max age. */
export function watchNeedingData(tickers: string[], data: Record<string, WatchData>, now: number): string[] {
  return tickers.filter(t => !data[t] || now - data[t].fetchedAt > QUOTE_MAX_AGE_MS);
}

export function inBatches<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Where the price sits between the 52-week low (0) and high (1), or null without a usable range. */
export function rangePosition({ price, low52, high52 }: WatchData): number | null {
  if (low52 == null || high52 == null || high52 <= low52) return null;
  return Math.min(1, Math.max(0, (price - low52) / (high52 - low52)));
}

export function rangeWords(position: number): string {
  if (position <= 0.15) return t().board.nearLow;
  if (position >= 0.85) return t().board.nearHigh;
  return t().board.midRange;
}

/** The usual signal for a watched stock. No bucket or thesis (those are for holdings); the 52-week high backs up thin history. */
export function watchSignal(d: WatchData, history: PricePoint[], daysToEarnings: number | null, cfg: SignalConfig): PositionSignal {
  return computeSignal({
    ticker: d.ticker, assetType: 'stock', bucket: null, thesisIntact: true,
    currentPrice: d.price, history, daysToEarnings, fallbackHigh: d.high52,
  }, cfg);
}

export type BoardZone = HoldingBucket | 'add-watch';
export interface BoardDragItem { ticker: string; from: BoardZone | null }

/** Decision labels take holdings you own (never cash). Watching is for tickers you type in, so nothing drops there. */
export const canDropOnBoard = (item: BoardDragItem, zone: BoardZone, markable: Set<string>): boolean =>
  zone !== 'add-watch' && zone !== item.from && markable.has(item.ticker.toUpperCase());
