/** Tickers not in the session's failed set; a failed ticker is tried once, then only on Retry. */
export function withoutFailed(tickers: string[], failed: ReadonlySet<string>): string[] {
  return tickers.filter(t => !failed.has(t));
}

/** Tickers an automatic load should fetch: no fresh data and not already failed this session. */
export function tickersToAutoLoad(
  tickers: string[],
  hasFreshData: (ticker: string) => boolean,
  failed: ReadonlySet<string>,
): string[] {
  return withoutFailed(tickers.filter(t => !hasFreshData(t)), failed);
}

/** Sorted failed tickers that are still held; sold tickers shouldn't keep a banner alive. */
export function failedAmong(held: string[], failed: ReadonlySet<string>): string[] {
  return held.filter(t => failed.has(t)).sort();
}
