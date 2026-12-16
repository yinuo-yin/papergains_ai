import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchNextEarningsDate } from './finnhub';
import { NoKeyError } from './marketData';

describe('fetchNextEarningsDate', () => {
  beforeEach(() => {
    // Local-dev style answer: no function, so the site counts as keyless and no own key exists.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rethrows NoKeyError so callers do not cache "no date"', async () => {
    await expect(fetchNextEarningsDate('AAPL', null)).rejects.toBeInstanceOf(NoKeyError);
  });
});
