import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fitWithin, sendScreenshot } from './screenshot';

vi.mock('./marketData', () => ({ authHeaders: async () => ({ Authorization: 'Bearer t' }) }));

const fetchMock = vi.fn();
let consent: string | null;
beforeEach(() => {
  consent = '1';
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', { getItem: () => consent });
});
afterEach(() => vi.unstubAllGlobals());

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('sendScreenshot', () => {
  it('sends nothing without consent', async () => {
    consent = null;
    await expect(sendScreenshot('abc')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends nothing when the picture is too large', async () => {
    await expect(sendScreenshot('a'.repeat(4_000_001))).rejects.toThrow('too large');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the rows', async () => {
    fetchMock.mockResolvedValue(reply({ rows: [{ ticker: 'AAPL', shares: 1 }] }));
    expect(await sendScreenshot('abc')).toEqual([{ ticker: 'AAPL', shares: 1 }]);
  });

  it.each([
    [{ error: 'budget-used' }, 503, 'budget'],
    [{ error: 'rate-limited', retryAfter: 80000 }, 429, 'limit for now'],
    [{ error: 'rate-limited', retryAfter: 5 }, 429, 'busy'],
    [{ error: 'unreadable' }, 422, "couldn't be read"],
    [{}, 413, 'too large'],
    [{}, 500, 'unavailable'],
  ])('explains %j (%i) in plain words', async (body, status, words) => {
    fetchMock.mockResolvedValue(reply(body, status));
    await expect(sendScreenshot('abc')).rejects.toThrow(words);
  });

  it('keeps the shape of a downscaled picture', () => {
    expect(fitWithin(3136, 1000)).toEqual({ width: 1568, height: 500 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
