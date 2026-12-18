import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ACTIVITY_KEY, loadActivity, saveActivity, clearActivity } from './activityStorage';

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  });
});

describe('activityStorage', () => {
  it('round-trips a versioned value', () => {
    saveActivity([{ at: 1, text: 'Bought 1 AAPL in Demo' }]);
    expect(JSON.parse(localStorage.getItem(ACTIVITY_KEY)!).v).toBe(1);
    expect(loadActivity()).toEqual([{ at: 1, text: 'Bought 1 AAPL in Demo' }]);
  });

  it('is empty when missing, corrupt or from an unknown version', () => {
    expect(loadActivity()).toEqual([]);
    localStorage.setItem(ACTIVITY_KEY, 'nope');
    expect(loadActivity()).toEqual([]);
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify({ v: 99, entries: [{ at: 1, text: 'x' }] }));
    expect(loadActivity()).toEqual([]);
  });

  it('clear removes the key', () => {
    saveActivity([]);
    clearActivity();
    expect(localStorage.getItem(ACTIVITY_KEY)).toBeNull();
  });
});
