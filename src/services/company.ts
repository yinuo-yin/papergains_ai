import type { Metrics } from '../engine/snapshot';
import { METRICS_CACHE, PROFILE_CACHE, readCached, writeCached } from '../storage/companyStorage';
import { fetchProfile, fetchMetrics, loadErrorMessage, FinnhubError, type CompanyProfile } from './earnings';
import { isCashTicker } from './finnhub';
import { NoKeyError, SignInRequiredError } from './marketData';
import { DEMO_TICKERS } from '../data/seed';
import type { Text } from '../i18n';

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

/** One profile request per ticker, shared by company names and industries. */
const loadProfile = (ticker: string, token: string | null) =>
  cachedFetch(PROFILE_CACHE, ticker, () => fetchProfile(ticker, token));

/** Names for these tickers, without cash; one that cannot load is left out, to be tried again later. */
export async function loadCompanyNames(tickers: string[], token: string | null): Promise<Record<string, string>> {
  const unique = [...new Set(tickers.map(t => t.toUpperCase()))].filter(t => !isCashTicker(t));
  const names: Record<string, string> = {};
  await Promise.all(unique.map(async t => {
    const name = (await loadProfile(t, token).catch(() => null))?.name;
    if (name) names[t] = name;
  }));
  return names;
}

export function cachedIndustries(tickers: string[]): Record<string, string | null> {
  return Object.fromEntries(tickers.map(t => [t, readCached<CompanyProfile>(PROFILE_CACHE, t)?.industry ?? null]));
}

/**
 * Fetch the industries not in the cache, one at a time. Returns a message if any could not load.
 * A busy Finnhub or a missing key stops everything; after a sign-in refusal only demo tickers go on.
 */
export async function loadIndustries(tickers: string[], token: string | null, isCancelled: () => boolean): Promise<Text | null> {
  let message: Text | null = null;
  let signedOut = false;
  for (const ticker of tickers) {
    if (isCancelled()) break;
    if (signedOut && !DEMO_TICKERS.has(ticker)) continue;
    try {
      await loadProfile(ticker, token);
    } catch (err) {
      message = loadErrorMessage(err);
      if (err instanceof SignInRequiredError) signedOut = true;
      else if (err instanceof NoKeyError || (err instanceof FinnhubError && err.status === 429)) break;
    }
  }
  return message;
}
