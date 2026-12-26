import type { PortfolioSnapshot, UserProfile, WatchItem, HoldingBucket, TickerEarnings } from '../types';
import { RULES, formatProfile, buildEarningsSection } from './prompt';

/** The server adds these to every request itself (api/_buddyRules.ts, kept equal by a test); here they only feed the preview. */
export const BUDDY_RULES = `${RULES}
4. You only see percentages and tickers, never dollar amounts or share counts. Do not ask for them, and do not guess them.
5. When you name a company or fund, give its ticker too, like Apple (AAPL).`;

const BUCKET_LABELS: Record<HoldingBucket, string> = {
  'add':        'Want to add more',
  'dip-buy':    'Would buy on a dip',
  'hold':       'Holding steady',
  'exit-watch': 'Considering selling',
};

export interface BuddyContextInput {
  snapshot: PortfolioSnapshot;
  profile: UserProfile;
  accounts: string[];
  watchItems: WatchItem[];
  buckets: Record<string, HoldingBucket>;
  earnings: Record<string, TickerEarnings>;
  includeProfile: boolean;
}

const pct = (v: number) => `${v.toFixed(1)}%`;
const signedPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

function holdingLines(snapshot: PortfolioSnapshot): string[] {
  return snapshot.positions.map(p => {
    const gain = p.gainLossPct != null ? `, ${signedPct(p.gainLossPct)} gain/loss` : '';
    return `  ${p.ticker} (${p.assetType}): ${pct(p.weightPct)} of portfolio${gain}`;
  });
}

function boardLines(buckets: Record<string, HoldingBucket>): string[] {
  return (Object.keys(BUCKET_LABELS) as HoldingBucket[]).flatMap(bucket => {
    const tickers = Object.keys(buckets).filter(t => buckets[t] === bucket);
    return tickers.length > 0 ? [`  ${BUCKET_LABELS[bucket]}: ${tickers.join(', ')}`] : [];
  });
}

/** True when no box, shared or for one of these accounts, has any text. */
export function isProfileBlank(profile: UserProfile, accounts: string[]): boolean {
  return [profile.global, ...accounts.map(a => profile.accounts[a])]
    .every(a => !a || ![a.goal, a.style, a.rules, a.other].some(t => t?.trim()));
}

/** Per-account profile text is relabelled "Account N" so real account names never leave the device. Empty when blank. */
export function profileText(profile: UserProfile, accounts: string[]): string {
  if (isProfileBlank(profile, accounts)) return '';
  const labels = accounts.map((_, i) => `Account ${i + 1}`);
  const relabelled: UserProfile = {
    global: profile.global,
    accounts: Object.fromEntries(
      accounts.flatMap((a, i) => (profile.accounts[a] ? [[labels[i], profile.accounts[a]]] : [])),
    ),
  };
  return formatProfile(relabelled, labels).trim();
}

function section(title: string, lines: string[]): string | null {
  return lines.length > 0 ? `--- ${title} ---\n${lines.join('\n')}` : null;
}

/**
 * De-identified portfolio summary for the built-in buddy (sent to the AI provider). Percentages and tickers only:
 * no dollar amounts, share counts, cost basis, account names, cash, or the activity log.
 * Pure function; the investor profile (free text) is included only when `includeProfile` is set.
 */
export function buildBuddyContext(input: BuddyContextInput): string {
  const { snapshot, profile, accounts, watchItems, buckets, earnings, includeProfile } = input;
  // The earnings builder prints public consensus as "$2.40"; dropping "$" keeps the no-dollar guarantee checkable.
  const earningsText = buildEarningsSection(snapshot, earnings)?.replace(/\$/g, '').replace('consensus EPS', 'EPS estimate') ?? null;
  const profileBody = includeProfile ? profileText(profile, accounts) : '';

  return [
    `--- HOLDINGS (weights as % of portfolio, as of ${snapshot.asOf}) ---\n${holdingLines(snapshot).join('\n')}`,
    section('SECTOR MIX', snapshot.sectorWeights.map(s => `  ${s.sector}: ${pct(s.weightPct)}`)),
    section('CONCENTRATION FLAGS', snapshot.concentrationFlags.map(f => `  ${f}`)),
    section('DECISION BOARD', boardLines(buckets)),
    section('WATCHING (not owned)', watchItems.length > 0 ? [`  ${watchItems.map(w => w.ticker).join(', ')}`] : []),
    earningsText,
    profileBody ? `--- MY INVESTMENT PROFILE ---\n${profileBody}` : null,
  ].filter(Boolean).join('\n\n');
}

/** Everything the model receives besides the conversation: the server's rules, then the summary. */
export const buddyPreview = (summary: string) => `${BUDDY_RULES}\n\n${summary}`;
