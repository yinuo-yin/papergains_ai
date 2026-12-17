import { useSyncExternalStore } from 'react';
import { needsSignIn, siteHasNoKey, subscribeSiteKey } from '../services/marketData';

/** True when market data can be fetched: the site has a key (or might) or the user added their own. */
export function useHasMarketData(ownKey: string | null): boolean {
  const siteMissing = useSyncExternalStore(subscribeSiteKey, siteHasNoKey);
  return ownKey !== null || !siteMissing;
}

/** True when the site wants a sign-in before it will serve prices for these tickers. */
export function useNeedsSignIn(): boolean {
  return useSyncExternalStore(subscribeSiteKey, needsSignIn);
}
