import { useEffect, useState } from 'react';
import { cachedIndustries, loadIndustries } from '../services/company';
import type { Text } from '../i18n';

/** Finnhub industries for held companies, fetched while the caller is on screen. */
export function useIndustries(tickers: string[], finnhubKey: string | null, canFetch: boolean) {
  const [result, setResult] = useState<{ error: Text | null; loaded?: string }>({ error: null });
  const [attempt, setAttempt] = useState(0);
  const tickerKey = [...tickers].sort().join(',');

  useEffect(() => {
    if (!canFetch || !tickerKey) return;
    let cancelled = false;
    void loadIndustries(tickerKey.split(','), finnhubKey, () => cancelled).then(message => {
      // A new object always re-renders, which re-reads the cache.
      if (!cancelled) setResult({ error: message, loaded: tickerKey });
    });
    return () => { cancelled = true; };
  }, [tickerKey, finnhubKey, canFetch, attempt]);

  return {
    industries: cachedIndustries(tickers),
    error: result.error?.() ?? null,
    loading: canFetch && !!tickerKey && result.loaded !== tickerKey,
    retry: () => { setResult({ error: null }); setAttempt(n => n + 1); },
  };
}
