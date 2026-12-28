import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadIdeas, renameIdeas, saveIdeas, takeIdeas } from './ideasStorage';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
});
afterEach(() => vi.unstubAllGlobals());

const saved = (key: string) => ({ tried: { day: '2026-12-24', key } });

describe('renameIdeas', () => {
  it("moves one account's ideas to the new name and back", () => {
    saveIdeas('account:Old', saved('AAPL:1'));
    saveIdeas('all', saved('KO:1'));
    renameIdeas('account:Old', 'account:New');
    expect(loadIdeas('account:New')).toEqual(saved('AAPL:1'));
    expect(loadIdeas('account:Old')).toEqual({});
    expect(loadIdeas('all')).toEqual(saved('KO:1'));
    renameIdeas('account:New', 'account:Old');
    expect(loadIdeas('account:Old')).toEqual(saved('AAPL:1'));
  });

  it('drops ideas left under the new name by a removed account', () => {
    saveIdeas('account:New', saved('KO:1'));
    renameIdeas('account:Old', 'account:New');
    expect(loadIdeas('account:New')).toEqual({});
  });
});

describe('takeIdeas', () => {
  it("removes a gone account's ideas and hands them back", () => {
    saveIdeas('account:Gone', saved('AAPL:1'));
    saveIdeas('all', saved('KO:1'));
    expect(takeIdeas(['account:Gone', 'account:Never'])).toEqual({ 'account:Gone': saved('AAPL:1') });
    expect(loadIdeas('account:Gone')).toEqual({});
    expect(loadIdeas('all')).toEqual(saved('KO:1'));
  });
});
