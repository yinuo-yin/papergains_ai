import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { SEED_HOLDINGS, isDemoHolding, demoOnlyTickers } from './seed';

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
    expect([...DEMO_TICKERS].sort()).toEqual(['AAPL', 'BND', 'JPM', 'KO', 'SPAXX', 'VTI', 'VXUS']);
  });

  it('matches the copy in api/ (which must not import from src/)', () => {
    expect([...API_DEMO_TICKERS].sort()).toEqual([...DEMO_TICKERS].sort());
  });
});
