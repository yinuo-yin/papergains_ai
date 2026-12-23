import { describe, it, expect } from 'vitest';
import { SNOOZE_MS, dismissReminder, loadDismissal, showReminder } from './reminder';
import { SEED_HOLDINGS } from '../data/seed';
import type { Holding } from '../types';

const own: Holding[] = [{ id: 'm1', ticker: 'AAPL', shares: 1, lastPrice: 1, account: 'A', assetType: 'stock' }];
const now = new Date('2026-01-01T12:00:00Z').getTime();
const base = { member: true, holdings: own, profileBlank: true, dismissal: null, now };

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
};

describe('profile reminder', () => {
  it('shows only to members with their own holdings and a blank profile', () => {
    expect(showReminder(base)).toBe(true);
    expect(showReminder({ ...base, member: false })).toBe(false);
    expect(showReminder({ ...base, profileBlank: false })).toBe(false);
    expect(showReminder({ ...base, holdings: [] })).toBe(false);
    expect(showReminder({ ...base, holdings: SEED_HOLDINGS })).toBe(false);
    expect(showReminder({ ...base, holdings: [...own, SEED_HOLDINGS[0]] })).toBe(false);
  });

  it('hides for 14 days, then for good after a second "Not now"', () => {
    const store = memory();
    const first = dismissReminder(now, store);
    expect(loadDismissal(store)).toEqual(first);
    expect(showReminder({ ...base, dismissal: first, now: now + SNOOZE_MS - 1 })).toBe(false);
    expect(showReminder({ ...base, dismissal: first, now: now + SNOOZE_MS })).toBe(true);
    const second = dismissReminder(now + SNOOZE_MS, store);
    expect(showReminder({ ...base, dismissal: second, now: now + 100 * SNOOZE_MS })).toBe(false);
  });
});
