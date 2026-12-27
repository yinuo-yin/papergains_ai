// The log of ideas shown (synced in the vault) and its prices (a small cache in this browser only).
import { addToLog, type LogEntry, type PriceRow } from '../engine/ideaRecord';
import { nyDate } from '../engine/playground';
import { savedIdeaSets } from './ideasStorage';
import type { Idea } from '../../api/_ideas';

const LOG_KEY = 'pg:me:idea-log';
const PRICES_KEY = 'pg:me:idea-prices';

/** `day` is the New York date the row was downloaded. */
export type SavedPrices = Record<string, PriceRow & { day: string }>;

function read<T>(key: string, empty: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null ?? empty; } catch { return empty; }
}

export const loadIdeaLog = () => read<LogEntry[]>(LOG_KEY, []);
export const loadIdeaPrices = () => read<SavedPrices>(PRICES_KEY, {});
export const saveIdeaPrices = (prices: SavedPrices) => localStorage.setItem(PRICES_KEY, JSON.stringify(prices));

/** Logs the names of a set shown at `at`. True if the log changed. */
export function recordIdeas(ideas: Idea[], at: number): boolean {
  const log = loadIdeaLog();
  const next = addToLog(log, ideas, nyDate(at));
  if (next !== log) localStorage.setItem(LOG_KEY, JSON.stringify(next));
  return next !== log;
}

/** Logs the sets still saved on this device, with their own dates. Sample data is never recorded. */
export const fillIdeaLog = (demo: boolean): boolean =>
  !demo && savedIdeaSets().map(set => recordIdeas(set.ideas, set.at)).includes(true);

export function clearIdeaRecord(): void {
  localStorage.removeItem(LOG_KEY);
  localStorage.removeItem(PRICES_KEY);
}
