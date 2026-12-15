import { describe, it, expect } from 'vitest';
import type { Holding } from '../types';
import { SEED_HOLDINGS, isDemoHolding } from './seed';

const real: Holding = { id: 'manual-1', ticker: 'MSFT', shares: 1, lastPrice: 1, account: 'Taxable', assetType: 'stock' };

describe('isDemoHolding', () => {
  it('recognizes every seed holding', () => {
    expect(SEED_HOLDINGS.every(isDemoHolding)).toBe(true);
  });

  it('does not match real holdings', () => {
    expect(isDemoHolding(real)).toBe(false);
  });
});
