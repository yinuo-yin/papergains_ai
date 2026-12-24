import { useState, useCallback, useMemo, useRef } from 'react';
import type { Position, TickerEarnings } from '../types';
import {
  localISODate, emptyTickerEarnings,
  calendarIsStale, historyIsStale, analystIsStale,
} from '../engine/earnings';
import { withoutFailed, failedAmong } from '../engine/fetchGate';
import { NoKeyError } from '../services/marketData';
import { fetchEarningsCalendar, fetchEpsHistory, fetchAnalystTrends, FinnhubError } from '../services/earnings';
import { loadEarnings, saveEarnings, type EarningsStore } from '../storage/earningsStorage';
import { t, useMessage, type Text } from '../i18n';

/** Only individual stocks report earnings; ETFs, funds, crypto and cash are skipped. */
export function earningsTickers(positions: Position[]): string[] {
  return [...new Set(
    positions.filter(p => p.assetType === 'stock').map(p => p.ticker.toUpperCase()),
  )].sort();
}

/** Earnings for held stocks. */
export function useEarnings(positions: Position[], finnhubKey: string | null) {
  return useEarningsQueue(earningsTickers(positions), finnhubKey, false);
}

/** Earnings for watched tickers: its own queue on the watch limiter, a 429 stops it. */
export function useWatchEarnings(tickers: string[], finnhubKey: string | null) {
  return useEarningsQueue(tickers, finnhubKey, true);
}

function useEarningsQueue(wanted: string[], finnhubKey: string | null, watch: boolean) {
  const [store, setStore]       = useState<EarningsStore>(() => loadEarnings());
  const [loading, setLoading]   = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError]       = useMessage();

  const tickerKey = wanted.join(',');
  const tickers = useMemo(() => (tickerKey ? tickerKey.split(',') : []), [tickerKey]);
  const inFlight = useRef(false);
  const failedTickers = useRef(new Set<string>());

  /** Fetch whatever is stale (or everything when `force`), one ticker at a time. */
  const refresh = useCallback(async (force = false, auto = false) => {
    const queue = auto ? withoutFailed(tickers, failedTickers.current) : tickers;
    if (queue.length === 0 || inFlight.current) return;

    inFlight.current = true;
    setLoading(true);
    if (!auto) setError(null);
    setProgress({ done: 0, total: queue.length });

    let fatal: Text | null = null;

    for (let i = 0; i < queue.length && !fatal; i++) {
      const ticker = queue[i];
      const now = Date.now();
      const today = localISODate();
      const entry: TickerEarnings = { ...(loadEarnings()[ticker] ?? emptyTickerEarnings(ticker)) };

      try {
        if (force || calendarIsStale(entry, now)) {
          const { next, last } = await fetchEarningsCalendar(ticker, finnhubKey, today, watch);
          entry.next = next;
          entry.last = last;
          entry.calendarFetchedAt = Date.now();
        }
        if (force || historyIsStale(entry, now, today)) {
          entry.history = await fetchEpsHistory(ticker, finnhubKey, watch);
          entry.historyFetchedAt = Date.now();
        }
        if (force || analystIsStale(entry, now)) {
          entry.analyst = await fetchAnalystTrends(ticker, finnhubKey, watch);
          entry.analystFetchedAt = Date.now();
        }
        failedTickers.current.delete(ticker);
      } catch (err) {
        if (err instanceof NoKeyError || (err instanceof FinnhubError && (err.status === 401 || (watch && err.status === 429)))) fatal = err.text;
        else {
          failedTickers.current.add(ticker);
        }
      }

      // Re-read the store: the held and watch queues write the same key and may overlap.
      const next = { ...loadEarnings(), [ticker]: entry };
      saveEarnings(next);
      setStore(next);
      setProgress({ done: i + 1, total: queue.length });
    }

    if (fatal) setError(fatal);
    else {
      const stillFailed = failedAmong(tickers, failedTickers.current);
      setError(stillFailed.length ? () => t().errors.earningsFailed(stillFailed.join(', ')) : null);
    }

    inFlight.current = false;
    setLoading(false);
    setProgress(null);
  }, [finnhubKey, tickers, watch, setError]);

  const retryFailed = useCallback(() => {
    failedTickers.current.clear();
    return refresh();
  }, [refresh]);

  /** Entries for the stocks currently held (cached data may include sold tickers). */
  const entries = useMemo(() => {
    const out: Record<string, TickerEarnings> = {};
    for (const t of tickers) if (store[t]) out[t] = store[t];
    return out;
  }, [store, tickers]);

  const lastUpdated = useMemo(() => {
    const times = Object.values(entries).map(e => e.calendarFetchedAt ?? 0);
    return times.length ? Math.max(...times) || null : null;
  }, [entries]);

  return { tickers, entries, loading, progress, error, refresh, retryFailed, lastUpdated };
}
