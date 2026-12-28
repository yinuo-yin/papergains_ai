import type { Holding } from '../types';

const DEMO_ID_PREFIX = 'seed-';

export const isDemoHolding = (h: Holding): boolean => h.id.startsWith(DEMO_ID_PREFIX);

/** An account made of demo rows only. What is added to it is demo too, so it leaves with the demo. */
export const isDemoAccount = (holdings: Holding[], account: string): boolean => {
  const rows = holdings.filter(h => h.account === account);
  return rows.length > 0 && rows.every(isDemoHolding);
};

export const demoId = (id: string) => `${DEMO_ID_PREFIX}${id}`;

/** What an addition builds on: the first real holding added pushes the demo out. Real rows are never removed. */
export const baseFor = (holdings: Holding[], incoming: (Holding | { ticker: string })[]): Holding[] =>
  incoming.some(h => !('id' in h && isDemoHolding(h))) ? holdings.filter(h => !isDemoHolding(h)) : holdings;

// Tickers held only through demo holdings (not also held for real), upper-cased.
export function demoOnlyTickers(holdings: Holding[]): string[] {
  const real = new Set(holdings.filter(h => !isDemoHolding(h)).map(h => h.ticker.toUpperCase()));
  const demo = holdings.filter(isDemoHolding).map(h => h.ticker.toUpperCase());
  return [...new Set(demo)].filter(t => !real.has(t));
}

// Fictional demo portfolio — round, made-up numbers. Not anyone's real holdings.
export const SEED_HOLDINGS: Holding[] = [
  // ── Taxable ──────────────────────────────────────────────
  { id: 'seed-vti-tax',  ticker: 'VTI',  name: 'Vanguard Total Stock Market ETF', shares: 100, costBasis: 200, lastPrice: 250, account: 'Taxable', assetType: 'etf' },
  { id: 'seed-bnd-tax',  ticker: 'BND',  name: 'Vanguard Total Bond Market ETF',  shares: 100, costBasis: 75,  lastPrice: 72,  account: 'Taxable', assetType: 'etf' },
  { id: 'seed-aapl-tax', ticker: 'AAPL', name: 'Apple',                            shares: 50,  costBasis: 150, lastPrice: 200, account: 'Taxable', assetType: 'stock' },
  { id: 'seed-ko-tax',   ticker: 'KO',   name: 'Coca-Cola',                        shares: 50,  costBasis: 55,  lastPrice: 60,  account: 'Taxable', assetType: 'stock' },
  { id: 'seed-jpm-tax',  ticker: 'JPM',  name: 'JPMorgan Chase',                   shares: 20,  costBasis: 150, lastPrice: 200, account: 'Taxable', assetType: 'stock' },
  // ── Roth IRA ─────────────────────────────────────────────
  { id: 'seed-aapl-roth', ticker: 'AAPL', name: 'Apple',                           shares: 25,  costBasis: 100, lastPrice: 200, account: 'Roth IRA', assetType: 'stock' },
  { id: 'seed-vxus-roth', ticker: 'VXUS', name: 'Vanguard Total International ETF', shares: 100, costBasis: 55, lastPrice: 60,  account: 'Roth IRA', assetType: 'etf' },
  { id: 'seed-cash-roth', ticker: 'SPAXX', name: 'Cash (money market)',            shares: 1000, costBasis: 1, lastPrice: 1,   account: 'Roth IRA', assetType: 'cash' },
];

/** Tickers of the demo portfolio, and VOO for the sample playground. /api may serve these to signed-out visitors. */
export const DEMO_TICKERS: ReadonlySet<string> = new Set([...SEED_HOLDINGS.map(h => h.ticker), 'VOO']);
