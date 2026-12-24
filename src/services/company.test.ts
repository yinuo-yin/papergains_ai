import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./earnings', async () => {
  class FinnhubError extends Error {
    status: number;
    constructor(status: number) { super(); this.status = status; }
  }
  return { fetchMetrics: vi.fn(), fetchIndustry: vi.fn(), loadErrorMessage: () => () => 'failed', FinnhubError };
});
vi.mock('./marketData', () => {
  class NoKeyError extends Error {}
  class SignInRequiredError extends NoKeyError {}
  return { NoKeyError, SignInRequiredError };
});

import { fetchIndustry, fetchMetrics, FinnhubError } from './earnings';
import { SignInRequiredError } from './marketData';
import { cachedIndustries, loadIndustries, loadMetrics } from './company';
import { parseMetrics } from '../engine/snapshot';

const metrics = parseMetrics({ metric: { peTTM: 10 } });

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
  vi.mocked(fetchMetrics).mockReset().mockResolvedValue(metrics);
  vi.mocked(fetchIndustry).mockReset().mockResolvedValue('Banking');
  vi.useRealTimers();
});

describe('loadMetrics', () => {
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

describe('loadIndustries', () => {
  const load = (tickers: string[]) => loadIndustries(tickers, null, () => false);

  it('fetches each company once, empty answers included', async () => {
    vi.mocked(fetchIndustry).mockResolvedValueOnce(null);
    expect(await load(['AAA', 'BBB'])).toBeNull();
    await load(['AAA', 'BBB']);
    expect(fetchIndustry).toHaveBeenCalledTimes(2);
    expect(cachedIndustries(['AAA', 'BBB', 'CCC'])).toEqual({ AAA: null, BBB: 'Banking', CCC: null });
  });

  it('stops when Finnhub is busy', async () => {
    vi.mocked(fetchIndustry).mockRejectedValueOnce(new (FinnhubError as unknown as new (s: number) => Error)(429));
    expect((await load(['AAA', 'BBB']))?.()).toBe('failed');
    expect(fetchIndustry).toHaveBeenCalledTimes(1);
  });

  it('keeps loading demo tickers after a sign-in refusal', async () => {
    vi.mocked(fetchIndustry).mockRejectedValueOnce(new SignInRequiredError());
    await load(['ZZZ', 'YYY', 'KO']);
    expect(vi.mocked(fetchIndustry).mock.calls.map(c => c[0])).toEqual(['ZZZ', 'KO']);
  });
});
