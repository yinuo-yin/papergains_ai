// Re-downloadable company data, cache only (not synced): { ticker → { at, value } }.

export const METRICS_CACHE = { key: 'pg:me:metrics', maxAgeMs: 86_400_000 };
export const PROFILE_CACHE = { key: 'pg:me:profiles', maxAgeMs: 30 * 86_400_000 };

type Cache = typeof METRICS_CACHE;
type Entries<T> = Record<string, { at: number; value: T }>;

function load<T>(cache: Cache): Entries<T> {
  try { return JSON.parse(localStorage.getItem(cache.key) ?? '{}') as Entries<T>; } catch { return {}; }
}

/** The cached value, or undefined when there is none or it has expired. */
export function readCached<T>(cache: Cache, ticker: string, now = Date.now()): T | undefined {
  const entry = load<T>(cache)[ticker];
  return entry && now - entry.at <= cache.maxAgeMs ? entry.value : undefined;
}

export function writeCached<T>(cache: Cache, ticker: string, value: T, now = Date.now()): void {
  localStorage.setItem(cache.key, JSON.stringify({ ...load<T>(cache), [ticker]: { at: now, value } }));
}

export function clearCompanyCaches(): void {
  localStorage.removeItem(METRICS_CACHE.key);
  localStorage.removeItem(PROFILE_CACHE.key);
  localStorage.removeItem('pg:me:sectors'); // industries saved before 5.4.1
}
