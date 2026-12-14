import type { TickerEarnings } from '../types';
import { CALENDAR_MAX_AGE_HOURS } from '../engine/earnings';

const KEY = 'pg:me:earnings-v2'; // ticker → TickerEarnings

export type EarningsStore = Record<string, TickerEarnings>;

export function loadEarnings(): EarningsStore {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as EarningsStore) : {};
  } catch {
    return {};
  }
}

export function saveEarnings(store: EarningsStore): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function clearEarnings(): void {
  localStorage.removeItem(KEY);
}

/**
 * Next earnings date from the earnings cache, for the signals engine.
 * Returns undefined when there is no fresh calendar entry (caller should fetch),
 * otherwise the date or null (no report scheduled in the window).
 */
export function getFreshNextEarningsDate(ticker: string, now = Date.now()): string | null | undefined {
  const entry = loadEarnings()[ticker.toUpperCase()];
  if (!entry || entry.calendarFetchedAt == null) return undefined;
  if (now - entry.calendarFetchedAt > CALENDAR_MAX_AGE_HOURS * 3600000) return undefined;
  return entry.next?.date ?? null;
}
