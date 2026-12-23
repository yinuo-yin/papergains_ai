import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./earnings', () => ({ fetchMetrics: vi.fn() }));

import { fetchMetrics } from './earnings';
import { loadMetrics } from './company';
import { parseMetrics } from '../engine/snapshot';

const metrics = parseMetrics({ metric: { peTTM: 10 } });

describe('loadMetrics', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });
    vi.mocked(fetchMetrics).mockReset().mockResolvedValue(metrics);
    vi.useRealTimers();
  });

  it('calls once for a day, also when asked twice at once', async () => {
    await Promise.all([loadMetrics('ZZZ', null), loadMetrics('ZZZ', null)]);
    expect(await loadMetrics('ZZZ', null)).toEqual(metrics);
    expect(fetchMetrics).toHaveBeenCalledTimes(1);
  });

  it('calls again once the cache is stale', async () => {
    vi.useFakeTimers();
    await loadMetrics('ZZZ', null);
    vi.advanceTimersByTime(86_400_001);
    await loadMetrics('ZZZ', null);
    expect(fetchMetrics).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failure', async () => {
    vi.mocked(fetchMetrics).mockRejectedValueOnce(new Error('busy'));
    await expect(loadMetrics('ZZZ', null)).rejects.toThrow('busy');
    expect(await loadMetrics('ZZZ', null)).toEqual(metrics);
  });
});
