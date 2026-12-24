// The sums behind the Ideas view: cash, thin and crowded sectors, what is sent, and when to ask again.
import type { Holding, Position, UserProfile } from '../types';
import type { IdeaRequest } from '../../api/_ideas';
import { isDemoHolding } from '../data/seed';
import { profileText } from './buddyContext';
import { FUNDS, LIMITS, SECTORS, healthCheck } from './health';
import { sectorName, t } from '../i18n';

export const THIN_SECTOR = 5; // percent
export const IDEAS_CASH_POINT = 1; // percent of cash at which "What stands out" mentions ideas
export const IDEAS_PER_DAY = 5; // the server's limit (api/ideas.ts, kept equal by a test)
const DAY_MS = 86_400_000;

/** Ideas use your own holdings, leaving any demo rows out; with nothing of your own, it is the demo. */
export function ideaHoldings(holdings: Holding[]): { demo: boolean; holdings: Holding[] } {
  const own = holdings.filter(h => !isDemoHolding(h));
  return own.length ? { demo: false, holdings: own } : { demo: true, holdings };
}

/** The one account Ideas can narrow to: the selected one, if it has holdings here. */
export const ideaAccount = (holdings: Holding[], selected: string): string | null =>
  holdings.some(h => h.account === selected) ? selected : null;

/** Where a scope's ideas are saved in this browser. Never sent. */
export const ideaScope = (account: string | null) => (account === null ? 'all' : `account:${account}`);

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
 * Cash per account, as dollars (screen only) and as a share of the whole portfolio. Counts cash positions
 * and money market funds. The amount to invest entered at import is already saved as a CASH position.
 */
export function cashSummary(positions: Position[]): { accounts: AccountCash[]; value: number; pct: number } {
  const total = positions.reduce((s, p) => s + p.marketValue, 0);
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const byAccount = new Map<string, number>();
  for (const p of positions.filter(isCashLike)) {
    for (const a of p.accounts) byAccount.set(a.account, (byAccount.get(a.account) ?? 0) + a.marketValue);
  }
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
): IdeaRequest {
  const text = profile ? profileText(profile.profile, profile.accounts) : '';
  return {
    cashPct: round(cashSummary(positions).pct),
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

/** Only All accounts asks by itself; one account waits for the button, so browsing accounts spends nothing. */
export const isAutoRefreshDue = (account: string | null, tried: { day: string; key: string } | undefined, day: string, key: string) =>
  account === null && isRefreshDue(tried, day, key);

/** An estimate from the asks made on this device in the last 24 hours, the server's window. */
export const setsLeft = (asks: number[], now = Date.now()) => Math.max(0, IDEAS_PER_DAY - asks.filter(at => now - at < DAY_MS).length);

/** Asks that leave none until the server's `retryAfterS` has passed. */
export const spentAsks = (retryAfterS: number, now: number): number[] => Array(IDEAS_PER_DAY).fill(now - DAY_MS + retryAfterS * 1000);

const pctWhole = (v: number) => `${v.toFixed(0)}%`;

/** Plain words for how the sector's share would move if the chosen cash went into this idea. */
export function mixLine({ label, before, after }: { label: string; before: number; after: number }, oneAccount = false): string {
  const name = label === 'Funds' ? t().ideas.fundsShort : sectorName(label);
  if (Math.round(after) === Math.round(before)) return t().ideas.mixTooSmall(name, pctWhole(before), oneAccount);
  return t().ideas.mixMoves(name, pctWhole(before), pctWhole(after), oneAccount);
}
