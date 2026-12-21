import type { WatchData } from '../types';

const KEY = 'pg:me:watch-data'; // ticker → WatchData, cache only (not synced)

export type WatchDataStore = Record<string, WatchData>;

export function loadWatchData(): WatchDataStore {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
}

export function saveWatchData(store: WatchDataStore): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function clearWatchData(): void {
  localStorage.removeItem(KEY);
}
