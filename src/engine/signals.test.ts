import { describe, it, expect } from 'vitest';
import { computeSignal, repriceSignal, type SignalInput } from './signals';
import { DEFAULT_SIGNAL_CONFIG as cfg } from '../types';

const input: SignalInput = {
  ticker: 'AAA', assetType: 'stock', bucket: null, thesisIntact: true, currentPrice: 100, history: [], daysToEarnings: 1,
};
const history = Array.from({ length: 60 }, (_, i) => ({ date: `d${i}`, adjClose: 100 }));

describe('signals', () => {
  it('claims nothing without price history or a 52-week high', () => {
    expect(computeSignal(input, cfg)).toMatchObject({ referenceQuality: 'none', chase: 'ok', drawdownState: 'normal', eligibleForDryPowder: false });
  });

  it('uses the 52-week high when history is missing', () => {
    expect(computeSignal({ ...input, fallbackHigh: 200 }, cfg)).toMatchObject({ referenceQuality: 'fallback', drawdown: -0.5 });
  });

  it('judges a saved signal at the current price', () => {
    const saved = computeSignal({ ...input, history }, cfg);
    expect(saved.chase).toBe('high_into_earnings');
    const now = repriceSignal(saved, { ...input, currentPrice: 60 }, cfg);
    expect(now).toMatchObject({ currentPrice: 60, referenceHigh: 100, drawdown: -0.4, chase: 'ok', computedAt: saved.computedAt });
    expect(now.drawdownState).not.toBe('normal');
  });
});
