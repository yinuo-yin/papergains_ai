import { localISODate } from './earnings';
import { describe, it, expect } from 'vitest';
import {
  WATCH_CAP, canAddWatch, canDropOnBoard, watchRefusal, watchSignal, watchingTickers, watchNeedingData, inBatches, rangePosition, rangeWords,
} from './watch';
import { DEFAULT_SIGNAL_CONFIG, type WatchData, type WatchItem } from '../types';

const item = (ticker: string): WatchItem => ({ id: ticker, ticker, addedAt: 0 });
const wd = (ticker: string, fetchedAt: number, extra: Partial<WatchData> = {}): WatchData =>
  ({ ticker, price: 50, changePct: 1, fetchedAt, ...extra });

describe('watch cap', () => {
  it('allows adds below 15 and refuses at 15', () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => item(`T${i}`));
    expect(canAddWatch(items(WATCH_CAP - 1))).toBe(true);
    expect(canAddWatch(items(WATCH_CAP))).toBe(false);
  });
});

describe('watchingTickers', () => {
  it('drops held tickers and duplicates, upper-casing', () => {
    const items = [item('nvda'), item('KO'), item('NVDA'), item('MSFT')];
    expect(watchingTickers(items, new Set(['KO']))).toEqual(['NVDA', 'MSFT']);
  });
  it('shows a watched ticker again once it is sold', () => {
    expect(watchingTickers([item('KO')], new Set())).toEqual(['KO']);
  });
});

describe('watchNeedingData', () => {
  const now = 10_000_000;
  it('lists missing and older-than-15-minutes tickers only', () => {
    const data = { A: wd('A', now - 60_000), B: wd('B', now - 16 * 60_000) };
    expect(watchNeedingData(['A', 'B', 'C'], data, now)).toEqual(['B', 'C']);
  });
  it('is empty when all are fresh (second open makes no calls)', () => {
    expect(watchNeedingData(['A'], { A: wd('A', now) }, now)).toEqual([]);
  });
});

describe('inBatches', () => {
  it('splits 12 tickers into 5, 5 and 2', () => {
    expect(inBatches(Array.from({ length: 12 }, (_, i) => i), 5).map(b => b.length)).toEqual([5, 5, 2]);
  });
});

describe('52-week position', () => {
  it('maps price between low and high, clamped', () => {
    expect(rangePosition(wd('A', 0, { price: 15, low52: 10, high52: 20 }))).toBe(0.5);
    expect(rangePosition(wd('A', 0, { price: 25, low52: 10, high52: 20 }))).toBe(1);
  });
  it('is null without a usable range', () => {
    expect(rangePosition(wd('A', 0))).toBeNull();
    expect(rangePosition(wd('A', 0, { low52: 10, high52: 10 }))).toBeNull();
  });
  it('describes the ends in plain words', () => {
    expect(rangeWords(0.05)).toBe('near its yearly low');
    expect(rangeWords(0.5)).toBe('mid-range for the year');
    expect(rangeWords(0.95)).toBe('near its yearly high');
  });
});

describe('watchSignal', () => {
  it('flags a dip from the high, with no bucket or thesis gates', () => {
    const s = watchSignal(wd('ZZZ', 0, { price: 60, high52: 100 }), [], null, DEFAULT_SIGNAL_CONFIG);
    expect(s.drawdown).toBeLessThan(0);
    expect(s.drawdownState).not.toBe('normal');
    expect(s.eligibleForDryPowder).toBe(false);
  });

  it('uses the 52-week high when price history is missing', () => {
    const s = watchSignal(wd('ZZZ', 0, { price: 80, high52: 100 }), [], null, DEFAULT_SIGNAL_CONFIG);
    expect(s.referenceHigh).toBe(100);
    expect(s.referenceQuality).toBe('fallback');
  });

  it('warns about a high into earnings', () => {
    const s = watchSignal(wd('ZZZ', 0, { price: 99, high52: 100 }), [], localISODate(new Date(Date.now() + 3 * 86_400_000)), DEFAULT_SIGNAL_CONFIG);
    expect(s.chase).toBe('high_into_earnings');
  });
});

describe('canDropOnBoard', () => {
  const markable = new Set(['VTI']);
  it('takes a holding on any other decision', () => {
    expect(canDropOnBoard({ ticker: 'vti', from: null }, 'hold', markable)).toBe(true);
    expect(canDropOnBoard({ ticker: 'VTI', from: 'add' }, 'hold', markable)).toBe(true);
    expect(canDropOnBoard({ ticker: 'VTI', from: 'hold' }, 'hold', markable)).toBe(false);
  });
  it('refuses cash, tickers you do not own, and drops on Watching', () => {
    expect(canDropOnBoard({ ticker: 'SPAXX', from: null }, 'hold', markable)).toBe(false);
    expect(canDropOnBoard({ ticker: 'NVDA', from: 'add-watch' }, 'add', markable)).toBe(false);
    expect(canDropOnBoard({ ticker: 'VTI', from: 'hold' }, 'add-watch', markable)).toBe(false);
  });
});

describe('watchRefusal', () => {
  const items: WatchItem[] = [{ id: '1', ticker: 'NVDA', addedAt: 0 }];

  it('refuses names that are not tickers, holdings and repeats', () => {
    expect(['APPLE INC', 'NOT A TICKER!!', 'KO', 'NVDA', 'BRK.B'].map(t => watchRefusal(t, new Set(['KO']), items)))
      .toEqual(['bad', 'bad', 'held', 'watched', null]);
  });
});
