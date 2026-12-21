import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WatchData, WatchItem } from '../types';
import { watchingTickers, watchNeedingData } from '../engine/watch';
import { fetchWatchData } from '../services/watchData';
import { loadWatchData, saveWatchData } from '../storage/watchDataStorage';

/**
 * Price, day change and 52-week range for watched tickers you do not hold. Loads on open (missing or
 * stale, once per ticker per session) and on `refresh`, but only once holdings quotes are `ready`.
 * Written to its own cache key, never through the portfolio.
 */
export function useWatchData(
  watchItems: WatchItem[], heldTickers: Set<string>, finnhubKey: string | null, hasMarketData: boolean, ready: boolean,
) {
  const [data, setData] = useState(() => loadWatchData());
  const [signInTickers, setSignInTickers] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const autoTried = useRef(new Set<string>());

  const tickerKey = watchingTickers(watchItems, heldTickers).join(',');
  const tickers = useMemo(() => (tickerKey ? tickerKey.split(',') : []), [tickerKey]);

  const load = useCallback(async (queue: string[]) => {
    if (queue.length === 0 || inFlight.current) return;
    inFlight.current = true;
    queue.forEach(t => autoTried.current.add(t));
    setError(null);
    setProgress({ done: 0, total: queue.length });
    try {
      const known = loadWatchData();
      const res = await fetchWatchData(queue, known, finnhubKey, done => setProgress({ done, total: queue.length }));
      const merged = { ...loadWatchData(), ...res.data };
      saveWatchData(merged);
      setData(merged);
      setSignInTickers(res.signInTickers);
      if (res.rateLimited) setError('Finnhub is busy, try again in a minute.');
      else if (res.failed.length) setError(`Couldn't load watch prices for: ${res.failed.join(', ')}`);
    } catch {
      setError('Watch prices failed to load. Check your connection and try again.');
    } finally {
      inFlight.current = false;
      setProgress(null);
    }
  }, [finnhubKey]);

  useEffect(() => {
    if (!hasMarketData || !ready) return;
    const needing = watchNeedingData(tickers, data, Date.now()).filter(t => !autoTried.current.has(t));
    void load(needing);
  }, [tickers, data, hasMarketData, ready, load]);

  const refresh = useCallback(() => (hasMarketData ? load(tickers) : Promise.resolve()), [hasMarketData, load, tickers]);

  return { tickers, data: data as Record<string, WatchData>, signInTickers, progress, error, refresh };
}
