import { canUndo, snapshotChange, undoChange } from '../engine/undo';
import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { SEED_HOLDINGS, isDemoHolding, demoOnlyTickers, baseFor } from './seed';

const real: Holding = { id: 'manual-1', ticker: 'MSFT', shares: 1, lastPrice: 1, account: 'Taxable', assetType: 'stock' };

describe('isDemoHolding', () => {
  it('recognizes every seed holding', () => {
    expect(SEED_HOLDINGS.every(isDemoHolding)).toBe(true);
  });

  it('does not match real holdings', () => {
    expect(isDemoHolding(real)).toBe(false);
  });
});

describe('demoOnlyTickers', () => {
  it('lists demo tickers, skipping any also held for real', () => {
    const demo = SEED_HOLDINGS[0];
    expect(demoOnlyTickers([...SEED_HOLDINGS, real])).toContain(demo.ticker);
    const alsoReal: Holding = { ...real, ticker: demo.ticker.toLowerCase() };
    expect(demoOnlyTickers([...SEED_HOLDINGS, alsoReal])).not.toContain(demo.ticker);
  });

  it('is empty without demo holdings', () => {
    expect(demoOnlyTickers([real])).toEqual([]);
  });
});

import { DEMO_TICKERS } from './seed';
import { DEMO_TICKERS as API_DEMO_TICKERS } from '../../api/_demoTickers';
describe('DEMO_TICKERS', () => {
  it('lists every demo holding ticker', () => {
    expect([...DEMO_TICKERS].sort()).toEqual(['AAPL', 'BND', 'JPM', 'KO', 'SPAXX', 'VOO', 'VTI', 'VXUS']);
  });

  it('matches the copy in api/ (which must not import from src/)', () => {
    expect([...API_DEMO_TICKERS].sort()).toEqual([...DEMO_TICKERS].sort());
  });
});

describe('adding real holdings over the demo', () => {
  const real = (id: string, account = 'Taxable'): Holding => ({ id, ticker: 'MSFT', shares: 3, lastPrice: 1, account, assetType: 'stock' });
  const mixed = [...SEED_HOLDINGS, real('manual-1')];

  it('drops only demo rows, for a CSV import, manual entry or screenshot', () => {
    for (const added of [[real('Z1-MSFT')], [real('manual-2')], [{ ticker: 'MSFT' }]]) {
      expect(baseFor(mixed, added)).toEqual([real('manual-1')]);
    }
  });

  it('keeps everything when the demo itself is loaded or nothing is added', () => {
    expect(baseFor(mixed, SEED_HOLDINGS)).toBe(mixed);
    expect(baseFor(mixed, [])).toBe(mixed);
  });

  it('can be undone, bringing back what was there', () => {
    const added = [real('manual-2', 'Mine')];
    const next = [...baseFor(SEED_HOLDINGS, added), ...added];
    const change = snapshotChange(SEED_HOLDINGS, next);
    expect(canUndo(next, change)).toBe(true);
    expect(undoChange(next, change)).toEqual(SEED_HOLDINGS);
  });
});
