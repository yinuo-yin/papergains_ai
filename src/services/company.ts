import type { Metrics } from '../engine/snapshot';
import { METRICS_CACHE, readCached, writeCached } from '../storage/companyStorage';
import { fetchMetrics } from './earnings';

const pending = new Map<string, Promise<unknown>>();

/** Cached value, else one fetch per ticker at a time. Failures are not cached. */
function cachedFetch<T>(cache: typeof METRICS_CACHE, ticker: string, fetcher: () => Promise<T>): Promise<T> {
  const cached = readCached<T>(cache, ticker);
  if (cached !== undefined) return Promise.resolve(cached);
  const id = `${cache.key}:${ticker}`;
  let request = pending.get(id) as Promise<T> | undefined;
  if (!request) {
    request = fetcher()
      .then(value => { writeCached(cache, ticker, value); return value; })
      .finally(() => pending.delete(id));
    pending.set(id, request);
  }
  return request;
}

export function loadMetrics(ticker: string, token: string | null): Promise<Metrics> {
  return cachedFetch(METRICS_CACHE, ticker, () => fetchMetrics(ticker, token));
}
