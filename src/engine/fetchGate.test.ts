import { describe, it, expect } from 'vitest';
import { withoutFailed, tickersToAutoLoad, failedAmong } from './fetchGate';

describe('withoutFailed', () => {
  it('drops tickers that already failed this session', () => {
    expect(withoutFailed(['AAA', 'BBB', 'CCC'], new Set(['BBB']))).toEqual(['AAA', 'CCC']);
  });
  it('keeps everything when nothing failed', () => {
    expect(withoutFailed(['AAA'], new Set())).toEqual(['AAA']);
  });
});

describe('tickersToAutoLoad', () => {
  const fresh = new Set(['AAA']);
  const isFresh = (t: string) => fresh.has(t);

  it('returns only stale tickers', () => {
    expect(tickersToAutoLoad(['AAA', 'BBB'], isFresh, new Set())).toEqual(['BBB']);
  });
  it('makes no calls when everything is fresh', () => {
    expect(tickersToAutoLoad(['AAA'], isFresh, new Set())).toEqual([]);
  });
  it('does not retry a failed ticker on reopen', () => {
    expect(tickersToAutoLoad(['AAA', 'BBB'], isFresh, new Set(['BBB']))).toEqual([]);
  });
  it('loads it again once the failed set is cleared (Retry)', () => {
    const failed = new Set(['BBB']);
    failed.clear();
    expect(tickersToAutoLoad(['BBB'], isFresh, failed)).toEqual(['BBB']);
  });
});

describe('failedAmong', () => {
  it('lists only held tickers that failed, sorted', () => {
    expect(failedAmong(['CCC', 'AAA', 'BBB'], new Set(['CCC', 'AAA', 'SOLD']))).toEqual(['AAA', 'CCC']);
  });
  it('is empty when nothing held failed', () => {
    expect(failedAmong(['AAA'], new Set(['SOLD']))).toEqual([]);
  });
});
