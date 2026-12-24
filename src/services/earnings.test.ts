import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./marketData', async () => {
  class NoKeyError extends Error {}
  class SignInRequiredError extends NoKeyError {}
  return { finnhubFetch: vi.fn(), needsSignIn: vi.fn(() => false), NoKeyError, SignInRequiredError };
});

import { finnhubFetch } from './marketData';
import { watchLimiter } from './watchData';
import { fetchAnalystTrends, fetchEpsHistory, FinnhubError } from './earnings';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('watched earnings calls', () => {
  beforeEach(() => { vi.mocked(finnhubFetch).mockReset(); vi.restoreAllMocks(); });

  it('go through the shared watch limiter, held ones do not', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async () => json([]));
    const acquire = vi.spyOn(watchLimiter, 'acquire').mockResolvedValue();
    await fetchEpsHistory('ZZZ', null, true);
    await fetchAnalystTrends('ZZZ', null, true);
    expect(acquire).toHaveBeenCalledTimes(2);
    await fetchEpsHistory('HELD', null);
    expect(acquire).toHaveBeenCalledTimes(2);
  });

  it('stop at a 429 with a plain message and no retry', async () => {
    vi.mocked(finnhubFetch).mockImplementation(async () => json({}, 429));
    vi.spyOn(watchLimiter, 'acquire').mockResolvedValue();
    await expect(fetchEpsHistory('ZZZ', null, true)).rejects.toMatchObject({
      status: 429, message: 'Finnhub is busy, try again in a minute.',
    });
    expect(vi.mocked(finnhubFetch)).toHaveBeenCalledTimes(1);
    expect(new FinnhubError(429, () => 'x')).toBeInstanceOf(FinnhubError);
  });
});
