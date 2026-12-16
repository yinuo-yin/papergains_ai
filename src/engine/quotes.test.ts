import { describe, it, expect } from 'vitest';
import { tickersNeedingQuotes } from './quotes';
import type { Holding, Quote } from '../types';

const h = (ticker: string, assetType: Holding['assetType'] = 'stock') =>
  ({ id: ticker, ticker, shares: 1, lastPrice: 1, account: 'A', assetType }) as Holding;
const q = (ticker: string, asOf: number): Quote => ({ ticker, price: 1, changePct: 0, asOf });

describe('tickersNeedingQuotes', () => {
  const now = 1_000_000_000;
  it('lists missing and stale tickers, skipping fresh quotes, cash and duplicates', () => {
    const holdings = [h('AAPL'), h('AAPL'), h('MSFT'), h('VTI'), h('SPAXX', 'cash'), h('FDRXX')];
    const quotes = { MSFT: q('MSFT', now - 60_000), VTI: q('VTI', now - 20 * 60_000) };
    expect(tickersNeedingQuotes(holdings, quotes, now)).toEqual(['AAPL', 'VTI']);
  });
  it('is empty when everything is fresh', () => {
    expect(tickersNeedingQuotes([h('AAPL')], { AAPL: q('AAPL', now) }, now)).toEqual([]);
  });
});
