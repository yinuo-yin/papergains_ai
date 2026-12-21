import { useEffect, useMemo, useRef, useState } from 'react';
import type { PositionSignal, PricePoint, SignalConfig, TickerEarnings, WatchData } from '../types';
import { daysBetween, localISODate } from '../engine/earnings';
import { watchSignal } from '../engine/watch';
import { getCachedHistory, setPriceHistory } from '../storage/signalStorage';
import { fetchHistory } from './useSignals';

/**
 * Signals for watched tickers, kept in memory only (never in the holdings signals cache). Price
 * history comes from the history endpoint, not Finnhub, and is fetched once per ticker per session
 * while `active` (the Analytics tab is open). The 52-week high stands in when history is missing.
 */
export function useWatchSignals(
  tickers: string[], data: Record<string, WatchData>, earnings: Record<string, TickerEarnings>,
  config: SignalConfig, active: boolean,
): Record<string, PositionSignal> {
  const [histories, setHistories] = useState<Record<string, PricePoint[]>>({});
  const tried = useRef(new Set<string>());

  useEffect(() => {
    if (!active) return;
    const missing = tickers.filter(t => data[t] && !tried.current.has(t));
    missing.forEach(t => tried.current.add(t));
    void Promise.all(missing.map(async t => {
      const cached = getCachedHistory(t);
      const fetched = cached ?? await fetchHistory(t);
      if (!cached && fetched?.length) setPriceHistory(t, fetched);
      return [t, fetched ?? []] as const;
    })).then(done => { if (done.length) setHistories(h => ({ ...h, ...Object.fromEntries(done) })); });
  }, [active, tickers, data]);

  return useMemo(() => {
    const today = localISODate();
    const signals: Record<string, PositionSignal> = {};
    for (const t of tickers) {
      if (!data[t] || !histories[t]) continue;
      const next = earnings[t]?.next?.date;
      const days = next ? daysBetween(today, next) : null;
      signals[t] = watchSignal(data[t], histories[t], days != null && days >= 0 ? days : null, config);
    }
    return signals;
  }, [tickers, data, histories, earnings, config]);
}
