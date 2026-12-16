import { useSyncExternalStore } from 'react';
import { siteHasNoKey, subscribeSiteKey } from '../services/marketData';

/** True when market data can be fetched: the site has a key (or might) or the user added their own. */
export function useHasMarketData(ownKey: string | null): boolean {
  const siteMissing = useSyncExternalStore(subscribeSiteKey, siteHasNoKey);
  return ownKey !== null || !siteMissing;
}
