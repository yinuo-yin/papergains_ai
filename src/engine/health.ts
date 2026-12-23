import type { Position, SectorWeight } from '../types';
import { isKnownETF } from '../data/etfSet';
import { getSector } from '../data/sectorMap';

export const LIMITS = { company: 20, topFive: 50, sector: 40 }; // percent; flagged at or above

export const FUNDS = 'Funds (not broken down)';
export const UNKNOWN = 'Unknown';

// Finnhub industry names, grouped into broad sectors.
const INDUSTRIES: Record<string, string[]> = {
  'Technology': ['Technology', 'Semiconductors', 'Electrical Equipment'],
  'Communication': ['Media', 'Communications', 'Telecommunication'],
  'Consumer': ['Retail', 'Automobiles', 'Auto Components', 'Beverages', 'Food Products', 'Tobacco', 'Consumer products',
    'Hotels, Restaurants & Leisure', 'Leisure Products', 'Textiles, Apparel & Luxury Goods', 'Diversified Consumer Services'],
  'Healthcare': ['Health Care', 'Pharmaceuticals', 'Biotechnology', 'Life Sciences Tools & Services'],
  'Financials': ['Banking', 'Financial Services', 'Insurance'],
  'Industrials': ['Aerospace & Defense', 'Airlines', 'Building', 'Construction', 'Machinery', 'Industrial Conglomerates',
    'Logistics & Transportation', 'Road & Rail', 'Marine', 'Transportation Infrastructure', 'Professional Services',
    'Commercial Services & Supplies', 'Trading Companies & Distributors', 'Distributors'],
  'Energy / Materials': ['Energy', 'Oil & Gas', 'Chemicals', 'Metals & Mining', 'Paper & Forest', 'Packaging'],
  'Utilities': ['Utilities'],
  'Real Estate': ['Real Estate'],
};

export const SECTORS = Object.keys(INDUSTRIES);

const SECTOR_OF = new Map(Object.entries(INDUSTRIES).flatMap(([sector, names]) => names.map(n => [n, sector] as const)));

/** A single company's stock, as opposed to a fund or cash. */
export const isCompany = (p: Position) => p.assetType === 'stock' && !isKnownETF(p.ticker);

export function sectorOf(p: Position, industry: string | null | undefined): string {
  if (p.assetType === 'cash') return 'Cash';
  if (!isCompany(p)) return FUNDS;
  const fromFinnhub = industry ? SECTOR_OF.get(industry) : undefined;
  if (fromFinnhub) return fromFinnhub;
  const builtIn = getSector(p.ticker);
  if (builtIn.startsWith('Tech')) return 'Technology';
  return builtIn === 'Other' ? UNKNOWN : builtIn;
}

export interface Share { name: string; pct: number }
export interface Overlap { ticker: string; accounts: string[]; pct: number }

export interface Health {
  largest: (Share & { flagged: boolean }) | null;
  topFive: { pct: number; count: number; flagged: boolean } | null;
  /** The largest real sector, plus every sector at or over the limit. */
  sector: { largest: Share; over: Share[] } | null;
  sectorWeights: SectorWeight[];
  overlaps: Overlap[];
}

const reaches = (pct: number, limit: number) => pct >= limit - 1e-9;
const sum = (positions: Position[]) => positions.reduce((s, p) => s + p.marketValue, 0);

/**
 * `positions` follow the account choice on screen; `allPositions` cover every account.
 * Funds and cash count in the totals but are never flagged.
 */
export function healthCheck(positions: Position[], allPositions: Position[], industries: Record<string, string | null>): Health {
  const total = sum(positions);
  const share = (value: number, of = total) => (of > 0 ? (value / of) * 100 : 0);

  const companies = total > 0 ? positions.filter(isCompany).sort((a, b) => b.marketValue - a.marketValue) : [];
  const [first] = companies;
  const five = companies.slice(0, 5);
  const fivePct = share(sum(five));

  const values = new Map<string, number>();
  for (const p of positions) {
    const name = sectorOf(p, industries[p.ticker]);
    values.set(name, (values.get(name) ?? 0) + p.marketValue);
  }
  const sectorWeights = [...values].map(([sector, value]) => ({ sector, weightPct: share(value) }));
  const sectors = sectorWeights
    .filter(s => ![FUNDS, UNKNOWN, 'Cash'].includes(s.sector) && s.weightPct > 0)
    .sort((a, b) => b.weightPct - a.weightPct)
    .map(s => ({ name: s.sector, pct: s.weightPct }));

  const allTotal = sum(allPositions);
  const overlaps = allPositions
    .filter(p => p.assetType !== 'cash' && p.accounts.length > 1)
    .map(p => ({ ticker: p.ticker, accounts: p.accounts.map(a => a.account), pct: share(p.marketValue, allTotal) }))
    .sort((a, b) => b.pct - a.pct);

  return {
    largest: first ? { name: first.ticker, pct: share(first.marketValue), flagged: reaches(share(first.marketValue), LIMITS.company) } : null,
    topFive: first ? { pct: fivePct, count: five.length, flagged: reaches(fivePct, LIMITS.topFive) } : null,
    sector: sectors.length ? { largest: sectors[0], over: sectors.filter(s => reaches(s.pct, LIMITS.sector)) } : null,
    sectorWeights,
    overlaps,
  };
}
