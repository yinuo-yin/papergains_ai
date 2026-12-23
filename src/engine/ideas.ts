// The sums behind the Ideas view: cash, thin and crowded sectors, what is sent, and when to ask again.
import type { Holding, Position, UserProfile } from '../types';
import type { IdeaRequest } from '../../api/_ideas';
import { isDemoHolding } from '../data/seed';
import { profileText } from './buddyContext';
import { FUNDS, LIMITS, SECTORS, healthCheck } from './health';

export const THIN_SECTOR = 5; // percent
export const IDEAS_CASH_POINT = 1; // percent of cash at which "What stands out" mentions ideas

/** Ideas use your own holdings, leaving any demo rows out; with nothing of your own, it is the demo. */
export function ideaHoldings(holdings: Holding[]): { demo: boolean; holdings: Holding[] } {
  const own = holdings.filter(h => !isDemoHolding(h));
  return own.length ? { demo: false, holdings: own } : { demo: true, holdings };
}

export interface AccountCash { account: string; value: number; pct: number }

/** Common money market funds, which some imports list as ordinary holdings rather than cash. */
const MONEY_MARKET = new Set([
  'SPAXX', 'FDRXX', 'FZFXX', 'SPRXX', 'FZDXX', 'FTEXX', 'FCASH', 'CORE',
  'VMFXX', 'VMRXX', 'VUSXX', 'SWVXX', 'SNVXX', 'SNOXX', 'SNSXX', 'TTTXX', 'JPLXX',
]);

/** Cash, a core position (SPAXX** in Fidelity files) or a known money market fund. */
export const isCashLike = (p: { assetType: string; ticker: string }) =>
  p.assetType === 'cash' || MONEY_MARKET.has(p.ticker.replace(/\*/g, '').toUpperCase());

/**
 * Cash per account, as dollars (screen only) and as a share of the whole portfolio. Counts cash positions,
 * money market funds and the "dry powder" amounts entered at import, which sit outside the holdings.
 */
export function cashSummary(positions: Position[], dryPowder: Record<string, number> | null = null): { accounts: AccountCash[]; value: number; pct: number } {
  const extra = Object.entries(dryPowder ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0);
  const total = positions.reduce((s, p) => s + p.marketValue, 0) + extra.reduce((s, [, v]) => s + v, 0);
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const byAccount = new Map<string, number>();
  for (const p of positions.filter(isCashLike)) {
    for (const a of p.accounts) byAccount.set(a.account, (byAccount.get(a.account) ?? 0) + a.marketValue);
  }
  for (const [account, v] of extra) byAccount.set(account, (byAccount.get(account) ?? 0) + v);
  const accounts = [...byAccount].filter(([, v]) => v > 0).map(([account, value]) => ({ account, value, pct: share(value) }));
  const value = accounts.reduce((s, a) => s + a.value, 0);
  return { accounts, value, pct: share(value) };
}

export interface SectorShare { sector: string; pct: number; state: 'crowded' | 'thin' | null }

export function sectorShares(positions: Position[], industries: Record<string, string | null>): SectorShare[] {
  const { sectorWeights } = healthCheck(positions, positions, industries);
  return SECTORS.map(sector => {
    const pct = sectorWeights.find(s => s.sector === sector)?.weightPct ?? 0;
    return { sector, pct, state: pct >= LIMITS.sector ? 'crowded' as const : pct < THIN_SECTOR ? 'thin' as const : null };
  }).sort((a, b) => b.pct - a.pct);
}

const round = (v: number) => Math.min(100, Math.max(0, Math.round(v * 10) / 10));

/** Everything /api/ideas is sent: percentages, tickers, the choice and, if opted in, profile text. No amounts or account names. */
export function buildIdeaRequest(
  positions: Position[],
  industries: Record<string, string | null>,
  sector: string,
  profile: { profile: UserProfile; accounts: string[] } | null,
  dryPowder: Record<string, number> | null = null,
): IdeaRequest {
  const text = profile ? profileText(profile.profile, profile.accounts) : '';
  return {
    cashPct: round(cashSummary(positions, dryPowder).pct),
    sector,
    sectors: healthCheck(positions, positions, industries).sectorWeights.map(s => ({ sector: s.sector, pct: round(s.weightPct) })),
    holdings: positions
      .filter(p => !isCashLike(p) && /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(p.ticker))
      .map(p => ({ ticker: p.ticker, pct: round(p.weightPct) })),
    ...(text && { profile: text }),
  };
}

/** The sector's share now and if `movedPct` of the portfolio went from cash into this idea. */
export function beforeAfter(ideaSector: string, positions: Position[], industries: Record<string, string | null>, movedPct: number) {
  const { sectorWeights } = healthCheck(positions, positions, industries);
  const before = sectorWeights.find(s => s.sector === ideaSector)?.weightPct ?? 0;
  return { label: ideaSector === FUNDS ? 'Funds' : ideaSector, before, after: before + movedPct };
}

/** Changes when any ticker or share count does; moving or renaming accounts does not. */
export function holdingsKey(holdings: Holding[]): string {
  const shares = new Map<string, number>();
  for (const h of holdings) shares.set(h.ticker.toUpperCase(), (shares.get(h.ticker.toUpperCase()) ?? 0) + h.shares);
  return [...shares].map(([ticker, n]) => `${ticker}:${n.toFixed(4)}`).sort().join(',');
}

/** One automatic try per day and per holdings change, whether or not it worked. */
export const isRefreshDue = (tried: { day: string; key: string } | undefined, day: string, key: string) =>
  tried?.day !== day || tried.key !== key;

const pctWhole = (v: number) => `${v.toFixed(0)}%`;

/** Plain words for how the sector's share would move if the chosen cash went into this idea. */
export function mixLine({ label, before, after }: { label: string; before: number; after: number }): string {
  if (Math.round(after) === Math.round(before)) return `The chosen cash is too small to change your ${label} share (${pctWhole(before)} of your portfolio).`;
  return `Putting the chosen cash here would take ${label} from ${pctWhole(before)} to ${pctWhole(after)} of your portfolio.`;
}
