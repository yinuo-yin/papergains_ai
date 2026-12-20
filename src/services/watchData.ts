import type { WatchData } from '../types';
import { finnhubFetch, NoKeyError, SignInRequiredError } from './marketData';
import { RateLimiter } from './rateLimiter';
import { WATCH_BATCH_SIZE, inBatches } from '../engine/watch';

/** Watch-only budget: 20 calls a minute, well under the site key's 60 shared by all members. */
export const WATCH_CALLS_PER_MINUTE = 20;
const sharedLimiter = new RateLimiter(WATCH_CALLS_PER_MINUTE, 60_000);

export class RateLimitedError extends Error {
  constructor() { super('Finnhub is busy, try again in a minute.'); }
}

export interface WatchResult {
  data: Record<string, WatchData>;
  failed: string[];
  signInTickers: string[];
  rateLimited: boolean;
}

async function getJson<T>(limiter: RateLimiter, endpoint: 'quote' | 'metric' | 'profile', ticker: string, token: string | null): Promise<T | null> {
  await limiter.acquire();
  const res = await finnhubFetch(endpoint, { symbol: ticker }, token);
  if (res.status === 429) throw new RateLimitedError();
  return res.ok ? await res.json() as T : null;
}

async function fetchTicker(
  ticker: string, known: WatchData | undefined, token: string | null, limiter: RateLimiter,
): Promise<WatchData | null> {
  const quote = await getJson<{ c?: number; dp?: number }>(limiter, 'quote', ticker, token);
  if (!quote?.c) return null;
  const metric = await getJson<{ metric?: { '52WeekHigh'?: number; '52WeekLow'?: number } }>(limiter, 'metric', ticker, token);
  const name = known?.name ?? (await getJson<{ name?: string }>(limiter, 'profile', ticker, token))?.name;
  return {
    ticker,
    name: name || undefined,
    price: quote.c,
    changePct: quote.dp ?? 0,
    low52: metric?.metric?.['52WeekLow'],
    high52: metric?.metric?.['52WeekHigh'],
    fetchedAt: Date.now(),
  };
}

/**
 * Load watch data in batches of 5 tickers, one batch after the other. A 429 or a missing key stops
 * everything; a sign-in refusal only marks that ticker, so demo tickers still load signed out.
 */
export async function fetchWatchData(
  tickers: string[],
  known: Record<string, WatchData>,
  token: string | null,
  onBatch: (done: number) => void = () => undefined,
  limiter: RateLimiter = sharedLimiter,
): Promise<WatchResult> {
  const result: WatchResult = { data: {}, failed: [], signInTickers: [], rateLimited: false };
  let done = 0;
  let stop: unknown = null;
  for (const batch of inBatches(tickers, WATCH_BATCH_SIZE)) {
    await Promise.all(batch.map(async t => {
      try {
        const d = await fetchTicker(t, known[t], token, limiter);
        if (d) result.data[t] = d; else result.failed.push(t);
      } catch (err) {
        if (err instanceof SignInRequiredError) result.signInTickers.push(t);
        else if (err instanceof RateLimitedError || err instanceof NoKeyError) stop = err;
        else result.failed.push(t);
      }
    }));
    done += batch.length;
    onBatch(done);
    if (stop) break;
  }
  result.rateLimited = stop instanceof RateLimitedError;
  return result;
}
