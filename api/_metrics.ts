// Public company figures from Finnhub for the Ideas scorecard, fetched with the site key and cached for a day.

/** Every field is optional: the first name Finnhub sends a number for wins. */
const FIELDS = {
  salesGrowth3y: ['revenueGrowth3Y'],
  salesGrowth: ['revenueGrowthTTMYoy'],
  epsGrowth3y: ['epsGrowth3Y'],
  epsGrowth: ['epsGrowthTTMYoy'],
  operatingMargin: ['operatingMarginTTM'],
  netMargin: ['netProfitMarginTTM'],
  roe: ['roeTTM', 'roeRfy'],
  debtToEquity: ['totalDebt/totalEquityQuarterly', 'totalDebt/totalEquityAnnual'],
  interestCover: ['netInterestCoverageTTM', 'netInterestCoverageAnnual'],
  pe: ['peTTM', 'peBasicExclExtraTTM'],
  ps: ['psTTM'],
  // Only to tell a loss and negative equity apart from missing figures.
  eps: ['epsTTM', 'epsBasicExclExtraItemsTTM'],
  bookValue: ['bookValuePerShareQuarterly', 'bookValuePerShareAnnual'],
} as const;

export type Metrics = Record<keyof typeof FIELDS, number | null>;

export const MAX_LOOKUPS = 45;
export const LOOKUPS_AT_ONCE = 5;
export const LOOKUP_TIME_MS = 8_000;
const CACHE_MS = 86_400_000;

/** Per server instance, so best-effort. Failures are not kept. */
const cache = new Map<string, { at: number; value: Metrics }>();

/** Test hook. */
export const resetMetricsCache = () => cache.clear();

async function fetchMetrics(ticker: string, key: string, signal: AbortSignal): Promise<Metrics> {
  const search = new URLSearchParams({ symbol: ticker, metric: 'all', token: key });
  const res = await fetch(`https://finnhub.io/api/v1/stock/metric?${search}`, { signal });
  const metric = res.ok ? (await res.json() as { metric?: Record<string, unknown> } | null)?.metric : undefined;
  if (!metric) throw new Error('no figures');
  const first = (names: readonly string[]) =>
    names.map(n => metric[n]).find((v): v is number => typeof v === 'number' && Number.isFinite(v)) ?? null;
  const figures = Object.fromEntries(Object.entries(FIELDS).map(([name, names]) => [name, first(names)])) as Metrics;
  // An empty reply is not kept, so the next request asks again.
  if (Object.values(figures).every(v => v === null)) throw new Error('no figures');
  return figures;
}

/** The figures that could be had in time; a ticker that failed is simply missing. */
export async function loadMetrics(tickers: string[], key: string, now = Date.now()): Promise<Map<string, Metrics>> {
  const found = new Map<string, Metrics>();
  const missing: string[] = [];
  for (const ticker of tickers) {
    const hit = cache.get(ticker);
    if (hit && now - hit.at < CACHE_MS) found.set(ticker, hit.value);
    else if (missing.length < MAX_LOOKUPS) missing.push(ticker);
  }
  const signal = AbortSignal.timeout(LOOKUP_TIME_MS);
  const worker = async () => {
    for (let ticker = missing.shift(); ticker && !signal.aborted; ticker = missing.shift()) {
      try {
        const value = await fetchMetrics(ticker, key, signal);
        cache.set(ticker, { at: now, value });
        found.set(ticker, value);
      } catch { /* scored without it */ }
    }
  };
  await Promise.all(Array.from({ length: LOOKUPS_AT_ONCE }, worker));
  return found;
}
