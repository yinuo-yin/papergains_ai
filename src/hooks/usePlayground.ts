import { useCallback, useEffect, useState } from 'react';
import type { Playground } from '../engine/playground';
import { loadPlayground, loadPlaygroundPrices, savePlayground } from '../storage/playgroundStorage';
import { updatePrices } from '../services/playgroundPrices';
import { NoKeyError } from '../services/marketData';
import { t, useMessage, type Text } from '../i18n';

/** The playground being shown. With sample data only, it lives in memory and nothing is saved. */
export function usePlayground(demo: boolean) {
  const [saved, setSaved] = useState(loadPlayground);
  const [sample, setSample] = useState<Playground | null>(null);
  const update = useCallback((next: Playground | null) => {
    if (demo) { setSample(next); return; }
    savePlayground(next);
    setSaved(next);
  }, [demo]);
  return { playground: demo ? sample : saved, update };
}

/** Cached prices for these tickers, updated when the set changes and on request. */
export function usePlaygroundPrices(tickers: string[], finnhubKey: string | null, since: string) {
  const [cache, setCache] = useState(loadPlaygroundPrices);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useMessage();
  const list = [...new Set(tickers)].sort().join(',');

  const load = useCallback(() => {
    const wanted = list.split(',');
    return updatePrices(wanted, finnhubKey, since).then(
      ({ fresh }): Text | null => {
        const failed = wanted.filter(x => !fresh[x]);
        return failed.length ? () => t().errors.quotesFailedFor(failed.join(', ')) : null;
      },
      (err: unknown): Text => (err instanceof NoKeyError ? err.text : () => t().errors.quotesFailed),
    ).then(problem => {
      setError(problem);
      setCache(loadPlaygroundPrices());
      setLoading(false);
    });
  }, [list, finnhubKey, since, setError]);

  useEffect(() => { void load(); }, [load]);

  const refresh = () => { setLoading(true); void load(); };
  return { cache, loading, error, refresh };
}
