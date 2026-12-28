import { describe, it, expect, vi } from 'vitest';
import { computeSignal, repriceSignal, type SignalInput } from './signals';
import { localISODate } from './earnings';
import { DEFAULT_SIGNAL_CONFIG as cfg } from '../types';

const input: SignalInput = {
  ticker: 'AAA', assetType: 'stock', bucket: null, thesisIntact: true, currentPrice: 100, history: [], earningsDate: localISODate(new Date(Date.now() + 86_400_000)),
};
const history = Array.from({ length: 60 }, (_, i) => ({ date: `d${i}`, adjClose: 100 }));

describe('signals', () => {
  it('claims nothing without price history or a 52-week high', () => {
    expect(computeSignal(input, cfg)).toMatchObject({ referenceQuality: 'none', chase: 'ok', drawdownState: 'normal', eligibleForDryPowder: false });
  });

  it('uses the 52-week high when history is missing', () => {
    expect(computeSignal({ ...input, fallbackHigh: 200 }, cfg)).toMatchObject({ referenceQuality: 'fallback', drawdown: -0.5 });
  });

  it('counts days to a report in local calendar days, keeping it on the day itself', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 23, 30));
    const saved = computeSignal({ ...input, history, earningsDate: '2026-12-21' }, cfg);
    expect(saved.daysToEarnings).toBe(1);
    vi.setSystemTime(new Date(2026, 11, 21, 23, 30));
    expect(repriceSignal(saved, input, cfg)).toMatchObject({ daysToEarnings: 0, chase: 'high_into_earnings' });
    vi.setSystemTime(new Date(2026, 11, 22, 0, 30));
    expect(repriceSignal(saved, input, cfg)).toMatchObject({ daysToEarnings: null, chase: 'near_high' });
    vi.useRealTimers();
  });

  it('judges a saved signal at the current price', () => {
    const saved = computeSignal({ ...input, history }, cfg);
    expect(saved.chase).toBe('high_into_earnings');
    const now = repriceSignal(saved, { ...input, currentPrice: 60 }, cfg);
    expect(now).toMatchObject({ currentPrice: 60, referenceHigh: 100, drawdown: -0.4, chase: 'ok', computedAt: saved.computedAt });
    expect(now.drawdownState).not.toBe('normal');
  });
});
