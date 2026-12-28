import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { lookUp } from './_lookup';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const NOW = Date.parse('2026-12-01T12:00:00Z');
const REPLIES: Record<string, unknown> = {
  '/quote': { c: 200, dp: 1.5 },
  '/stock/profile2': { name: 'Apple Inc', finnhubIndustry: 'Technology' },
  '/stock/metric': { metric: { '52WeekLow': 150, '52WeekHigh': 250, peTTM: 30.14 } },
  '/stock/recommendation': [{ period: '2026-11-01', strongBuy: 1, buy: 2, hold: 3, sell: 0, strongSell: 0 }],
  '/calendar/earnings': { earningsCalendar: [{ date: '2027-01-28', epsEstimate: 2.4 }] },
};
const reply = (url: string) => new Response(JSON.stringify(REPLIES[new URL(url).pathname.replace('/api/v1', '')]));

describe('lookUp', () => {
  it('puts the figures in compact text, sending Finnhub only the ticker', async () => {
    fetchMock.mockImplementation(async (url: string) => reply(url));
    expect(await lookUp(' aapl ', 'key', NOW)).toBe([
      'AAPL (Apple Inc, Technology)', 'price 200, day 1.50%', '52-week 150 to 250', 'P/E (TTM) 30.1',
      'analysts 2026-11: 1 strong buy, 2 buy, 3 hold, 0 sell, 0 strong sell', 'next earnings 2027-01-28, EPS estimate 2.4',
    ].join('\n'));
    for (const [url] of fetchMock.mock.calls) {
      const sent = [...new URL(url).searchParams.keys()].filter(k => !['token', 'metric', 'from', 'to'].includes(k));
      expect(sent).toEqual(['symbol']);
      expect(new URL(url).searchParams.get('symbol')).toBe('AAPL');
    }
  });

  it('refuses anything that is not a ticker without calling Finnhub', async () => {
    for (const bad of ['', 'my account 1234', 'AAPL&token=x', 'ABCDEFGHIJKLM']) expect(await lookUp(bad, 'key')).toBe('Not a valid ticker.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says when there is no data, and never throws', async () => {
    fetchMock.mockRejectedValue(new TypeError('down'));
    expect(await lookUp('ZZZZ', 'key')).toBe('No market data for ZZZZ.');
  });
});
