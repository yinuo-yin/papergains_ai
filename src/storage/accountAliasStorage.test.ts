import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ALIASES_KEY, loadAccountAliases, saveAccountAliases, clearAccountAliases } from './accountAliasStorage';

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  });
});

describe('accountAliasStorage', () => {
  it('round-trips a versioned value', () => {
    saveAccountAliases({ Old: 'Taxable' });
    expect(JSON.parse(localStorage.getItem(ALIASES_KEY)!).v).toBe(1);
    expect(loadAccountAliases()).toEqual({ Old: 'Taxable' });
  });

  it('is empty when missing, corrupt or from an unknown version, and drops non-text values', () => {
    expect(loadAccountAliases()).toEqual({});
    localStorage.setItem(ALIASES_KEY, 'nope');
    expect(loadAccountAliases()).toEqual({});
    localStorage.setItem(ALIASES_KEY, JSON.stringify({ v: 99, aliases: { A: 'B' } }));
    expect(loadAccountAliases()).toEqual({});
    localStorage.setItem(ALIASES_KEY, JSON.stringify({ v: 1, aliases: { A: 'B', C: 3 } }));
    expect(loadAccountAliases()).toEqual({ A: 'B' });
  });

  it('saving nothing, or clearing, removes the key', () => {
    saveAccountAliases({ A: 'B' });
    saveAccountAliases({});
    expect(localStorage.getItem(ALIASES_KEY)).toBeNull();
    saveAccountAliases({ A: 'B' });
    clearAccountAliases();
    expect(localStorage.getItem(ALIASES_KEY)).toBeNull();
  });
});
