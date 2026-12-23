import { describe, it, expect } from 'vitest';
import { parseEpsHistory } from './earnings';
import { earningsVerdict } from './verdict';

// Shape of Finnhub /stock/earnings; pairs are [actual, estimate], oldest first.
const history = (...quarters: [number | null, number | null][]) => parseEpsHistory(quarters.map(([actual, estimate], i) => ({
  actual, estimate, period: `2026-0${i + 1}-30`, quarter: i + 1, symbol: 'ZZZ', surprise: 0, surprisePercent: 0, year: 2026,
})));

const beat: [number, number] = [1.05, 1];
const miss: [number, number] = [0.95, 1];
const verdict = (latest: [number | null, number | null], ...prior: [number | null, number | null][]) =>
  earningsVerdict(history(...prior, latest))!;

describe('earningsVerdict', () => {
  it('reads 1.9% and 2% as about expected, and just above as news', () => {
    for (const actual of [1.019, 1.02, 0.98]) expect(verdict([actual, 1], beat, beat, beat).short).toBe('About as expected');
    expect(verdict([1.021, 1], beat, beat, beat).short).toBe('Beat by 2.1%');
  });

  it('reads 1 cent as about expected even when the percentage is large', () => {
    expect(verdict([0.06, 0.05]).short).toBe('About as expected');
    expect(verdict([0.21, 0.2]).short).toBe('About as expected');
    expect(verdict([1, 1]).detail).toContain('Matched the estimate exactly');
  });

  it('never prints a gap of $0.00 for estimates with more than two decimals', () => {
    expect(verdict([1.44, 1.4353]).detail).toContain('Beat the estimate by less than 1 cent a share (0.3%).');
  });

  it('shows cents only for small or zero estimates, either side of zero', () => {
    expect(verdict([0.09, 0.05]).short).toBe('Beat by 4 cents');
    expect(verdict([0.03, 0]).short).toBe('Beat by 3 cents');
    expect(verdict([-0.09, -0.05]).short).toBe('Lost 4 cents more than expected');
    expect(verdict([-0.09, -0.05]).detail).not.toContain('%)');
  });

  it('words a loss against an expected loss', () => {
    expect(verdict([-0.8, -1]).short).toBe('Lost 20% less than expected');
    expect(verdict([-1.2, -1]).detail).toContain('Lost more than expected by $0.20 a share (20%).');
    expect(verdict([0.5, -0.5]).short).toBe('Beat by 200%');
  });

  it('flags 10% or more, even with little history', () => {
    expect(verdict([1.1, 1]).detail).toBe('Beat the estimate by $0.10 a share (10%). Worth a look: a gap of 10% or more is large.');
    expect(verdict([0.9, 1], miss, miss, miss).detail).toContain('Worth a look');
  });

  it('flags a broken streak, and calls a repeat usual', () => {
    expect(verdict(miss, beat, beat, beat).detail).toContain('opposite way');
    expect(verdict(beat, beat, miss, beat).detail).toContain('Usual for this company: 2 of the 3');
    expect(verdict(beat, miss, miss, beat).detail).toContain('Mixed record');
    expect(verdict(beat, miss, miss, [1, 1]).detail).toContain('Mixed record');
  });

  it('says so with under 4 quarters or missing numbers', () => {
    expect(verdict(beat, beat, beat).detail).toContain('not enough history');
    expect(verdict(beat, [null, 1], beat, beat).detail).toContain('not enough history');
    expect(verdict([null, 1], beat).short).toBe('Not available');
    expect(verdict([1, null]).short).toBe('Not available');
    expect(earningsVerdict([])).toBeNull();
  });
});
