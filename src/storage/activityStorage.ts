import type { ActivityEntry } from '../engine/activity';

export const ACTIVITY_KEY = 'pg:me:activity';
const VERSION = 1;

export function loadActivity(): ActivityEntry[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    const parsed = raw ? JSON.parse(raw) as { v?: number; entries?: ActivityEntry[] } : null;
    return parsed?.v === VERSION && Array.isArray(parsed.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

export function saveActivity(entries: ActivityEntry[]): void {
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify({ v: VERSION, entries }));
}

export function clearActivity(): void {
  localStorage.removeItem(ACTIVITY_KEY);
}
