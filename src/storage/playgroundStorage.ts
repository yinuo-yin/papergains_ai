// The pretend portfolio (synced in the vault) and its downloaded prices (a cache in this browser only).
import type { Playground, PriceCache } from '../engine/playground';

const KEY = 'pg:me:playground';
const PRICES_KEY = 'pg:me:playground-prices';

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}

export const loadPlayground = () => read<Playground>(KEY);
export function savePlayground(playground: Playground | null): void {
  if (playground) localStorage.setItem(KEY, JSON.stringify(playground));
  else localStorage.removeItem(KEY);
}

export const loadPlaygroundPrices = (): PriceCache => read<PriceCache>(PRICES_KEY) ?? { quotes: {}, history: {} };
export const savePlaygroundPrices = (cache: PriceCache) => localStorage.setItem(PRICES_KEY, JSON.stringify(cache));

export function clearPlayground(): void {
  localStorage.removeItem(KEY);
  localStorage.removeItem(PRICES_KEY);
}
