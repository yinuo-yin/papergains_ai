import type { PortfolioSnapshot, Position, UserProfile, WatchItem, HoldingBucket, TickerEarnings, Holding, Quote, WatchData } from '../types';
import { RULES, formatProfile, buildEarningsSection } from './prompt';
import { cashIn } from './cash';
import { rangePosition, watchingTickers } from './watchList';

/** The server adds these to every request itself (api/_buddyRules.ts, kept equal by a test); here they only feed the preview. */
export const BUDDY_RULES = `${RULES}
4. The snapshot includes my shares, dollar amounts, cost and cash only while I share amounts with you. When it shows only percentages, do not ask for amounts and do not guess them. You never see account names.
5. When you name a company or fund, give its ticker too, like Apple (AAPL).
6. If you suggest buying or adding to anything, end your answer with one last line exactly like [[try: AAPL, MSFT]] listing only those tickers, five at most. Otherwise leave that line out.`;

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
  /** The holdings of the account(s) in view, for cash per account. */
  holdings: Holding[];
  quotes: Record<string, Quote>;
  watchData: Record<string, WatchData>;
  /** 52-week ranges of held tickers, as far as they are loaded. */
  ranges: Record<string, YearRange>;
  shareAmounts: boolean;
}

export interface YearRange { low52?: number | null; high52?: number | null }

const pct = (v: number) => `${v.toFixed(1)}%`;
const signedPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

const dollars = (v: number, digits = 0) => `$${v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const signedDollars = (v: number) => `${v >= 0 ? '+' : '-'}${dollars(Math.abs(v))}`;

/** Public market figures for one ticker, without "$" so they never read as the member's own money. */
function marketFacts(price: number | undefined, changePct: number | undefined, { low52, high52 }: YearRange = {}): string[] {
  if (!price) return [];
  const facts = [`price ${price.toFixed(2)}`];
  if (changePct !== undefined) facts.push(`day ${signedPct(changePct)}`);
  if (low52 != null && high52 != null) {
    const position = rangePosition({ price, low52, high52 });
    facts.push(`52-week ${low52.toFixed(2)} to ${high52.toFixed(2)}${position === null ? '' : ` (at ${Math.round(position * 100)}% of the range)`}`);
  }
  return facts;
}

function amountFacts(p: Position): string[] {
  if (p.assetType === 'cash') return [`value ${dollars(p.marketValue)}`];
  const facts = [`${p.shares.toLocaleString('en-US', { maximumFractionDigits: 4 })} shares`, `value ${dollars(p.marketValue)}`];
  if (p.costBasis === undefined) return [...facts, 'cost not recorded'];
  return [...facts, `cost ${dollars(p.costBasis, 2)} per share`, `total gain/loss ${signedDollars(p.totalGainLoss!)}`];
}

function holdingLines({ snapshot, quotes, ranges, shareAmounts }: BuddyContextInput): string[] {
  return [...snapshot.positions].sort((a, b) => b.weightPct - a.weightPct).map(p => {
    const gain = p.gainLossPct != null ? `, ${signedPct(p.gainLossPct)} gain/loss` : '';
    const market = p.assetType === 'cash' ? [] : marketFacts(p.lastPrice, quotes[p.ticker]?.changePct, ranges[p.ticker]);
    const facts = [...market, ...(shareAmounts ? amountFacts(p) : [])];
    return `  ${p.ticker} (${p.assetType}): ${pct(p.weightPct)} of portfolio${gain}${facts.map(f => `; ${f}`).join('')}`;
  });
}

function watchingLines(watched: string[], watchData: Record<string, WatchData>): string[] {
  return watched.map(t => {
    const d = watchData[t];
    const facts = d ? marketFacts(d.price, d.changePct, d) : [];
    return `  ${t}${facts.length ? `: ${facts.join('; ')}` : ''}`;
  });
}

/** Totals and cash per account, numbered like the profile so account names stay on the device. */
function amountLines({ snapshot, holdings, accounts }: BuddyContextInput): string[] {
  const cash = accounts.map((a, i) => ({ label: `Account ${i + 1}`, amount: cashIn(holdings, a) })).filter(c => c.amount > 0);
  const totalCash = cash.reduce((s, c) => s + c.amount, 0);
  const invested = snapshot.positions.reduce((s, p) => (p.assetType === 'cash' ? s : s + p.marketValue), 0);
  return [
    `  Total value (including cash): ${dollars(invested + totalCash)}`,
    `  Total cash: ${dollars(totalCash)}`,
    ...cash.map(c => `  ${c.label} cash: ${dollars(c.amount)}`),
  ];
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
 * De-identified portfolio summary for the built-in buddy (sent to the AI provider). Never account names, the
 * activity log or watch notes. Shares, dollar amounts, cost and cash only when `shareAmounts` is set; the
 * investor profile (free text) only when `includeProfile` is set. Pure function.
 */
export function buildBuddyContext(input: BuddyContextInput): string {
  const { snapshot, profile, accounts, watchItems, buckets, earnings, includeProfile, watchData, shareAmounts } = input;
  const watched = watchingTickers(watchItems, new Set(snapshot.positions.map(p => p.ticker.toUpperCase())));
  // The earnings builder prints public consensus as "$2.40"; dropping "$" keeps the no-amounts promise checkable.
  const earningsText = buildEarningsSection(snapshot, earnings, watched)?.replace(/\$/g, '').replaceAll('consensus EPS', 'EPS estimate') ?? null;
  const profileBody = includeProfile ? profileText(profile, accounts) : '';

  return [
    `--- HOLDINGS (weights as % of portfolio, as of ${snapshot.asOf}) ---\n${holdingLines(input).join('\n')}`,
    shareAmounts ? section('TOTALS AND CASH', amountLines(input)) : null,
    section('SECTOR MIX', snapshot.sectorWeights.map(s => `  ${s.sector}: ${pct(s.weightPct)}`)),
    section('CONCENTRATION FLAGS', snapshot.concentrationFlags.map(f => `  ${f}`)),
    section('DECISION BOARD', boardLines(buckets)),
    section('WATCHING (not owned)', watchingLines(watched, watchData)),
    earningsText,
    profileBody ? `--- MY INVESTMENT PROFILE ---\n${profileBody}` : null,
  ].filter(Boolean).join('\n\n');
}

/** Everything the model receives besides the conversation: the server's rules, then the summary. */
export const buddyPreview = (summary: string) => `${BUDDY_RULES}\n\n${summary}`;
