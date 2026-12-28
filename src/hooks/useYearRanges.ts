import { useEffect, useState } from 'react';
import type { Position } from '../types';
import type { Metrics } from '../engine/snapshot';
import type { YearRange } from '../engine/buddyContext';
import { loadMetrics } from '../services/company';
import { watchLimiter } from '../services/watchData';
import { FinnhubError } from '../services/earnings';
import { NoKeyError } from '../services/marketData';
import { METRICS_CACHE, readCached } from '../storage/companyStorage';

/**
 * 52-week ranges of these positions, from the company snapshot's cached figures. Missing ones load one
 * at a time on the slower watch limiter, so they never crowd out prices. Pass none to load nothing.
 */
export function useYearRanges(positions: Position[], finnhubKey: string | null): Record<string, YearRange> {
  const tickers = positions.filter(p => p.assetType !== 'cash').map(p => p.ticker);
  const tickerKey = tickers.join(',');
  const [, setLoaded] = useState(0);

  useEffect(() => {
    let stopped = false;
    void (async () => {
      for (const ticker of tickerKey ? tickerKey.split(',') : []) {
        if (readCached(METRICS_CACHE, ticker)) continue;
        await watchLimiter.acquire();
        if (stopped) return;
        try {
          await loadMetrics(ticker, finnhubKey);
          setLoaded(n => n + 1);
        } catch (e) {
          if (e instanceof NoKeyError || (e instanceof FinnhubError && e.status === 429)) return;
        }
      }
    })();
    return () => { stopped = true; };
  }, [tickerKey, finnhubKey]);

  return Object.fromEntries(tickers.flatMap(ticker => {
    const metrics = readCached<Metrics>(METRICS_CACHE, ticker);
    return metrics ? [[ticker, metrics]] : [];
  }));
}
