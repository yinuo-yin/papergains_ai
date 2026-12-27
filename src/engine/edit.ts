import type { Holding } from '../types';
import { parseAmount } from './number';

export type EditError = 'badShares' | 'zeroShares' | 'badCost' | 'badPrice';

/** The Edit holding form as a change to save. An empty cost removes it; an empty price keeps the old one. */
export function editPatch(shares: string, cost: string, price: string): Partial<Holding> | EditError {
  const newShares = parseAmount(shares);
  if (newShares === null) return 'badShares';
  if (newShares === 0) return 'zeroShares';
  const newCost = cost.trim() ? parseAmount(cost) : undefined;
  if (newCost === null) return 'badCost';
  const newPrice = price.trim() ? parseAmount(price) : undefined;
  if (newPrice === null) return 'badPrice';
  return { shares: newShares, costBasis: newCost, ...(newPrice !== undefined && { lastPrice: newPrice }) };
}
