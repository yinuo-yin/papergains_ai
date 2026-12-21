import type { WatchItem, HoldingBucket } from '../types';

const WATCH_KEY   = 'pg:me:watchlist';
const BUCKETS_KEY = 'pg:me:buckets';

// ── Watch items (Add Watch — tickers not yet in portfolio) ────────────────────

export function loadWatchItems(): WatchItem[] {
  try { return JSON.parse(localStorage.getItem(WATCH_KEY) ?? '[]'); } catch { return []; }
}

export function saveWatchItems(items: WatchItem[]): void {
  localStorage.setItem(WATCH_KEY, JSON.stringify(items));
}

export function clearWatchItems(): void {
  localStorage.removeItem(WATCH_KEY);
}

// ── Bucket assignments (existing holdings → bucket) ───────────────────────────
// Keyed by ticker (uppercase). A ticker in multiple accounts shares one bucket.

export function loadBuckets(): Record<string, HoldingBucket> {
  try { return JSON.parse(localStorage.getItem(BUCKETS_KEY) ?? '{}'); } catch { return {}; }
}

export function saveBuckets(buckets: Record<string, HoldingBucket>): void {
  localStorage.setItem(BUCKETS_KEY, JSON.stringify(buckets));
}
