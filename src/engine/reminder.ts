// The "tell us your goals" card: who sees it, and how "Not now" hides it. Kept on this device only.
import { isDemoHolding } from '../data/seed';
import type { Holding } from '../types';

/** Device-only (DEVICE_KEYS). */
export const REMINDER_KEY = 'pg:profile-reminder';
export const SNOOZE_MS = 14 * 86_400_000;

export interface Dismissal { times: number; at: number }

export function loadDismissal(storage: Pick<Storage, 'getItem'> = localStorage): Dismissal | null {
  try { return JSON.parse(storage.getItem(REMINDER_KEY) ?? 'null') as Dismissal | null; } catch { return null; }
}

export function dismissReminder(now: number, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Dismissal {
  const next = { times: (loadDismissal(storage)?.times ?? 0) + 1, at: now };
  storage.setItem(REMINDER_KEY, JSON.stringify(next));
  return next;
}

/** A second "Not now" hides it for good. */
const snoozed = (d: Dismissal | null, now: number) => d !== null && (d.times >= 2 || now - d.at < SNOOZE_MS);

export function showReminder({ member, holdings, profileBlank, dismissal, now }: {
  member: boolean; holdings: Holding[]; profileBlank: boolean; dismissal: Dismissal | null; now: number;
}): boolean {
  return member && profileBlank && holdings.length > 0 && !holdings.some(isDemoHolding) && !snoozed(dismissal, now);
}
