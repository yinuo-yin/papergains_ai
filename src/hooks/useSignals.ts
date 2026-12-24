import { useState, useCallback, useRef } from 'react';
import type { Position, PositionSignal, SignalConfig, HoldingBucket } from '../types';
import { computeSignal } from '../engine/signals';
import { useHasMarketData } from './useHasMarketData';
import { fetch52WeekHigh, fetchNextEarningsDate } from '../services/finnhub';
import { NoKeyError, authHeaders } from '../services/marketData';
import {
  loadSignalConfig, saveSignalConfig,
  loadSignals, saveSignals,
  loadThesis, saveThesis,
  getCachedHistory, setPriceHistory,
  getCachedEarnings, loadEarningsCache, saveEarningsCache,
} from '../storage/signalStorage';
import { getFreshNextEarningsDate } from '../storage/earningsStorage';
import { tickersToAutoLoad, failedAmong } from '../engine/fetchGate';
import { t, useMessage } from '../i18n';

// ── Fetch price history via Vercel proxy ──────────────────────────────────────

export async function fetchHistory(ticker: string): Promise<{ date: string; adjClose: number }[] | null> {
  try {
    const res = await fetch(`/api/history?ticker=${encodeURIComponent(ticker)}`, { headers: await authHeaders() });
    if (!res.ok) return null;
    const json = await res.json() as { data?: { date: string; adjClose: number }[] };
    return json.data ?? null;
  } catch {
    return null;
  }
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useSignals(
  positions: Position[],
  buckets: Record<string, HoldingBucket>,
  finnhubKey: string | null,
) {
  const hasMarketData = useHasMarketData(finnhubKey);
  const [signals, setSignals] = useState<Record<string, PositionSignal>>(() => loadSignals());
  const [config, setConfig]   = useState<SignalConfig>(() => loadSignalConfig());
  const [thesis, setThesis]   = useState<Record<string, boolean>>(() => loadThesis());
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useMessage();
  const inFlight = useRef(false);
  const failedHistory = useRef(new Set<string>());

  // ── Refresh all signals ─────────────────────────────────────────────────────

  const run = useCallback(async (auto: boolean) => {
    const investable = positions.filter(p => p.assetType !== 'cash');
    if (investable.length === 0 || inFlight.current) return;

    inFlight.current = true;
    setLoading(true);
    setError(null);
    const failed = failedHistory.current;
    const skipped = auto ? new Set(investable.map(p => p.ticker.toUpperCase()).filter(t => failed.has(t))) : new Set<string>();

    const newSignals: Record<string, PositionSignal> = {};
    const earningsCache = loadEarningsCache();

    await Promise.all(investable.map(async pos => {
      const ticker = pos.ticker.toUpperCase();

      // 1. Price history — use cache if fresh, else fetch
      let history = getCachedHistory(ticker);
      if (!history && skipped.has(ticker)) {
        history = [];
      } else if (!history) {
        const fetched = await fetchHistory(ticker);
        if (fetched && fetched.length > 0) {
          setPriceHistory(ticker, fetched);
          failed.delete(ticker);
          history = fetched;
        } else {
          failed.add(ticker);
          history = [];
        }
      }

      // 2. Fallback 52-week high (used when history is sparse)
      let fallbackHigh: number | undefined;
      if (history.length < 10 && hasMarketData) {
        const h52 = await fetch52WeekHigh(ticker, finnhubKey);
        if (h52) fallbackHigh = h52;
      }

      // 3. Earnings date — cache per ticker, refresh daily
      let daysToEarnings: number | null = null;
      // Prefer the Earnings tab's cache (same Finnhub calendar data) to avoid a duplicate call
      const fromEarnings = getFreshNextEarningsDate(ticker);
      const cachedDate = fromEarnings !== undefined ? fromEarnings : getCachedEarnings(ticker);
      let earningsDate: string | null = null;

      if (cachedDate !== undefined) {
        earningsDate = cachedDate;
      } else if (hasMarketData) {
        try {
          earningsDate = await fetchNextEarningsDate(ticker, finnhubKey);
          earningsCache[ticker] = { date: earningsDate, fetchedAt: Date.now() };
        } catch (err) {
          // No key yet: leave the date unknown and uncached so it loads once a key exists.
          if (!(err instanceof NoKeyError)) throw err;
        }
      }

      if (earningsDate) {
        const days = Math.round((new Date(earningsDate).getTime() - Date.now()) / 86400000);
        if (days >= 0) daysToEarnings = days;
      }

      // 4. Compute signal
      const signal = computeSignal({
        ticker,
        assetType: pos.assetType,
        bucket: buckets[ticker] ?? null,
        thesisIntact: thesis[ticker] ?? true,
        currentPrice: pos.lastPrice,
        history,
        daysToEarnings,
        fallbackHigh,
      }, config);

      newSignals[ticker] = signal;
    }));

    saveEarningsCache(earningsCache);
    saveSignals(newSignals);
    setSignals(newSignals);
    const stillFailed = failedAmong(investable.map(p => p.ticker.toUpperCase()), failed);
    if (stillFailed.length) setError(() => t().errors.historyFailed(stillFailed.join(', ')));
    inFlight.current = false;
    setLoading(false);
  }, [positions, buckets, thesis, config, finnhubKey, hasMarketData, setError]);

  const refresh = useCallback(() => run(false), [run]);

  /** Opening the Analytics tab: fetch only positions with missing or stale history, once per session. */
  const autoLoad = useCallback(async () => {
    const tickers = [...new Set(positions.filter(p => p.assetType !== 'cash').map(p => p.ticker.toUpperCase()))];
    const toLoad = tickersToAutoLoad(tickers, t => getCachedHistory(t) !== null, failedHistory.current);
    if (toLoad.length > 0) await run(true);
  }, [positions, run]);

  const retryFailed = useCallback(() => {
    failedHistory.current.clear();
    return run(false);
  }, [run]);

  // ── Recompute signals locally (no network) when config/thesis changes ────────

  const recompute = useCallback((cfg: SignalConfig, th: Record<string, boolean>) => {
    const cached = loadSignals();
    const history = Object.fromEntries(
      Object.entries(loadEarningsCache()),
    );
    const newSignals: Record<string, PositionSignal> = {};

    for (const pos of positions.filter(p => p.assetType !== 'cash')) {
      const ticker  = pos.ticker.toUpperCase();
      const prev    = cached[ticker];
      if (!prev) continue;

      const priceHistory = getCachedHistory(ticker) ?? [];
      const signal = computeSignal({
        ticker,
        assetType: pos.assetType,
        bucket: buckets[ticker] ?? null,
        thesisIntact: th[ticker] ?? true,
        currentPrice: pos.lastPrice,
        history: priceHistory,
        daysToEarnings: prev.daysToEarnings,
        fallbackHigh: prev.referenceQuality === 'fallback' ? prev.referenceHigh : undefined,
      }, cfg);

      newSignals[ticker] = signal;
    }

    // Keep any tickers not in current positions
    for (const [t, s] of Object.entries(cached)) {
      if (!newSignals[t]) newSignals[t] = s;
    }

    saveSignals(newSignals);
    setSignals(newSignals);
    void history; // suppress unused warning
  }, [positions, buckets]);

  // ── Config mutations ─────────────────────────────────────────────────────────

  const updateConfig = useCallback((cfg: SignalConfig) => {
    saveSignalConfig(cfg);
    setConfig(cfg);
    recompute(cfg, thesis);
  }, [recompute, thesis]);

  // ── Thesis toggle ─────────────────────────────────────────────────────────────

  const setThesisIntact = useCallback((ticker: string, value: boolean) => {
    const updated = { ...thesis, [ticker.toUpperCase()]: value };
    saveThesis(updated);
    setThesis(updated);
    recompute(config, updated);
  }, [thesis, config, recompute]);

  return {
    signals,
    config,
    thesis,
    loading,
    error,
    refresh,
    autoLoad,
    retryFailed,
    updateConfig,
    setThesisIntact,
  };
}
