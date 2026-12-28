import { describe, it, expect, vi } from 'vitest';
import { clearCompanyCaches } from './companyStorage';

describe('clearCompanyCaches', () => {
  it('removes the industries an earlier version saved, too', () => {
    const map = new Map([['pg:me:metrics', '{}'], ['pg:me:profiles', '{}'], ['pg:me:sectors', '{"AAPL":{}}']]);
    vi.stubGlobal('localStorage', { removeItem: (k: string) => map.delete(k) });
    clearCompanyCaches();
    expect(map.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
