import type { PortfolioSnapshot, UserProfile, WatchItem, HoldingBucket, TickerEarnings, Holding, Quote, WatchData } from '../types';
import { RULES, formatProfile, buildEarningsSection } from './prompt';
import { buildSnapshot } from './calc';
import { cashIn } from './cash';
import { analystTotal, averageSurprise, beatRecord, consensusLabel, consensusScore, daysBetween, formatEps, formatPct } from './earnings';
import { rangePosition, watchingTickers } from './watchList';

/** The server adds these to every request itself (api/_buddyRules.ts, kept equal by a test); here they only feed the preview. */
export const BUDDY_RULES = `${RULES}
4. The snapshot includes my account names, the holdings in each account, shares, dollar amounts, cost and cash only while I share amounts and account names with you. When it has account blocks, keep each account's holdings, cash and strategy apart and say which account a figure is for. When it shows only percentages, do not ask for amounts or account names and do not guess them.
5. When you name a company or fund, give its ticker too, like Apple (AAPL).
6. If you suggest buying or adding to anything, end your answer with one last line exactly like [[try: AAPL, MSFT]] listing only those tickers, five at most. Otherwise leave that line out.`;

const BUCKET_LABELS: Record<HoldingBucket, string> = {
  'add':        'Want to add more',
  'dip-buy':    'Would buy on a dip',
  'hold':       'Holding steady',
  'exit-watch': 'Considering selling',
};

export interface BuddyContextInput {
  /** Every account's holdings, whatever page is open. */
  holdings: Holding[];
  quotes: Record<string, Quote>;
  profile: UserProfile;
  accounts: string[];
  /** The page that is open: an account name, or 'all'. */
  viewing: string;
  watchItems: WatchItem[];
  buckets: Record<string, HoldingBucket>;
  earnings: Record<string, TickerEarnings>;
  includeProfile: boolean;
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

/** Next report, beat record and analyst score in one short run. */
function earningsFacts(e: TickerEarnings | undefined, asOf: string): string[] {
  if (!e) return [];
  const facts: string[] = [];
  if (e.next) {
    const estimate = e.next.epsEstimate == null ? '' : `, EPS estimate ${formatEps(e.next.epsEstimate).replace('$', '')}`;
    facts.push(`earnings ${e.next.date} (in ${daysBetween(asOf, e.next.date)} days${estimate})`);
  }
  const { beats, total } = beatRecord(e.history);
  if (total > 0) facts.push(`beat ${beats}/${total}, avg surprise ${formatPct(averageSurprise(e.history))}`);
  const rating = e.analyst[0];
  if (rating && analystTotal(rating) > 0) {
    const score = consensusScore(rating)!;
    facts.push(`analysts ${consensusLabel(score)} ${score.toFixed(2)}`);
  }
  return facts;
}

function holdingLines({ quotes, ranges }: BuddyContextInput, snapshot: PortfolioSnapshot): string[] {
  return [...snapshot.positions].sort((a, b) => b.weightPct - a.weightPct).map(p => {
    const gain = p.gainLossPct != null ? `, ${signedPct(p.gainLossPct)} gain/loss` : '';
    const market = p.assetType === 'cash' ? [] : marketFacts(p.lastPrice, quotes[p.ticker]?.changePct, ranges[p.ticker]);
    return `  ${p.ticker} (${p.assetType}): ${pct(p.weightPct)} of portfolio${gain}${market.map(f => `; ${f}`).join('')}`;
  });
}

function watchingLines(watched: string[], watchData: Record<string, WatchData>): string[] {
  return watched.map(t => {
    const d = watchData[t];
    const facts = d ? marketFacts(d.price, d.changePct, d) : [];
    return `  ${t}${facts.length ? `: ${facts.join('; ')}` : ''}`;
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

/** Per-account profile text is relabelled "Account N", for when account names are not shared. Empty when blank. */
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

/** Value, cash, sector mix and flags of the whole portfolio or one account. `of` names it in the flags. */
function totalLines(snapshot: PortfolioSnapshot, cash: number, of: string): string[] {
  const { totalValue, investedCost, investedPnL, investedPnLPct, investedWithoutCost, investedWithoutQuote, sectorWeights, concentrationFlags } = snapshot;
  const totals = [`value ${dollars(totalValue)}`, `cash ${dollars(cash)}`];
  if (investedCost !== null) {
    const percent = investedPnLPct === null ? '' : ` (${signedPct(investedPnLPct)})`;
    totals.push(`invested ${dollars(investedCost)}`, `gain/loss ${signedDollars(investedPnL!)}${percent}`);
    if (investedWithoutCost > 0) totals.push(`${investedWithoutCost} without cost left out`);
    if (investedWithoutQuote > 0) totals.push(`${investedWithoutQuote} without a quote left out`);
  }
  const lines = [totals.join(' | ')];
  if (sectorWeights.length) lines.push(`sectors: ${sectorWeights.map(s => `${s.sector} ${pct(s.weightPct)}`).join(', ')}`);
  if (concentrationFlags.length) lines.push(`concentration flags: ${concentrationFlags.map(f => f.replace('of portfolio', of)).join('; ')}`);
  return lines;
}

function positionRows(snapshot: PortfolioSnapshot): string[] {
  return snapshot.positions.filter(p => p.assetType !== 'cash').map(p => [
    p.ticker,
    `${p.shares.toLocaleString('en-US', { maximumFractionDigits: 4 })} sh`,
    // No price yet means no value or weight, not a value of zero.
    p.marketValue > 0 && `${dollars(p.marketValue)} | ${pct(p.weightPct)} of acct`,
    p.costBasis !== undefined && `cost ${dollars(p.costBasis, 2)}`,
    p.gainLossPct !== undefined && signedPct(p.gainLossPct),
  ].filter(Boolean).join(' | '));
}

// Kept: plan types (401k, 403b, 457b) and a year standing alone, not part of a longer or starred number.
// An import tells same-named accounts apart with " 1234" (then " 2"), which can look like a year:
// a year in that place stays only after a word that makes it a goal.
const MASK = /(\b(?:401\(?k|403\(?b|457\(?b)|(?<![a-z\p{Nd}*#.…•]|\p{Nd}-)(?!(?<=\s)(?<!(?:\b(?:target|goal|by|class of|retire)|目标|退休)\s)\d{4}(?:\s\d{1,2})?$)(?:19|20)\d\d(?![a-z\p{Nd}]|-\p{Nd}))|\p{Nd}{3,}/giu;

/** Account names as sent: account-number digits masked, and still distinct. */
export function sentNames(accounts: string[]): Map<string, string> {
  const sent = new Map<string, string>();
  const used = new Set<string>();
  for (const account of accounts) {
    const masked = account.replace(MASK, (_, kept?: string) => kept ?? '****');
    let name = masked;
    for (let n = 2; used.has(name); n++) name = `${masked} #${n}`;
    used.add(name);
    sent.set(account, name);
  }
  return sent;
}

function accountSection({ holdings, quotes, profile }: BuddyContextInput, account: string, name: string): string | null {
  const snapshot = buildSnapshot(holdings.filter(h => h.account === account), quotes);
  const own: UserProfile = { global: null, accounts: profile.accounts };
  // The first line of the formatted text is the account name, already in the title.
  const strategy = isProfileBlank(own, [account]) ? [] : ['strategy:', ...formatProfile(own, [account]).trim().split('\n').slice(1)];
  return section(`ACCOUNT: ${name}`, [...totalLines(snapshot, cashIn(holdings, account), 'of this account'), ...strategy, ...positionRows(snapshot)]);
}

/** Every account apart, then market figures once per ticker. */
function accountSections(input: BuddyContextInput, all: PortfolioSnapshot, watched: string[]): (string | null)[] {
  const { holdings, accounts, viewing, quotes, ranges, watchData, earnings } = input;
  const row = (ticker: string, facts: string[]) => [ticker, ...facts, ...earningsFacts(earnings[ticker], all.asOf)].join(' | ');
  const market = all.positions.filter(p => p.assetType !== 'cash').map(p => row(p.ticker, [
    p.assetType,
    ...(p.marketValue > 0 ? [`${pct(p.weightPct)} of portfolio`] : []),
    ...marketFacts(p.lastPrice, quotes[p.ticker]?.changePct, ranges[p.ticker]),
  ]));
  const watching = watched.map(t => {
    const d = watchData[t];
    return row(t, d ? marketFacts(d.price, d.changePct, d) : []);
  });
  const cash = accounts.reduce((s, a) => s + cashIn(holdings, a), 0);
  const names = sentNames(accounts);
  return [
    `Member is viewing: ${viewing === 'all' ? 'All accounts' : names.get(viewing)}\nAs of ${all.asOf}.`,
    section('WHOLE PORTFOLIO (all accounts)', totalLines(all, cash, 'of portfolio')),
    ...accounts.map(a => accountSection(input, a, names.get(a)!)),
    section('MARKET DATA (once per ticker; analyst score 1 = strong buy, 5 = strong sell)', market),
    section('WATCHING (not owned)', watching),
  ];
}

/** The whole portfolio in percentages, with no account names. */
function percentSections(input: BuddyContextInput, all: PortfolioSnapshot, watched: string[]): (string | null)[] {
  // The earnings builder prints public consensus as "$2.40"; dropping "$" keeps the no-amounts promise checkable.
  const earningsText = buildEarningsSection(all, input.earnings, watched)?.replace(/\$/g, '').replaceAll('consensus EPS', 'EPS estimate') ?? null;
  return [
    `--- HOLDINGS (weights as % of portfolio, as of ${all.asOf}) ---\n${holdingLines(input, all).join('\n')}`,
    section('SECTOR MIX', all.sectorWeights.map(s => `  ${s.sector}: ${pct(s.weightPct)}`)),
    section('CONCENTRATION FLAGS', all.concentrationFlags.map(f => `  ${f}`)),
    section('WATCHING (not owned)', watchingLines(watched, input.watchData)),
    earningsText,
  ];
}

/**
 * Portfolio summary for the built-in buddy (sent to the AI provider). Never the activity log or watch notes.
 * Account names, per-account holdings, amounts and per-account strategy only when `shareAmounts` is set;
 * the shared profile text only when `includeProfile` is set. Pure function.
 */
export function buildBuddyContext(input: BuddyContextInput): string {
  const { holdings, quotes, profile, accounts, watchItems, buckets, includeProfile, shareAmounts } = input;
  const all = buildSnapshot(holdings, quotes);
  const watched = watchingTickers(watchItems, new Set(all.positions.map(p => p.ticker)));
  // With account names shared, each account's text is already in its own block.
  const profileBody = includeProfile ? profileText(profile, shareAmounts ? [] : accounts) : '';

  return [
    ...(shareAmounts ? accountSections : percentSections)(input, all, watched),
    section('DECISION BOARD', boardLines(buckets)),
    profileBody ? `--- MY INVESTMENT PROFILE ---\n${profileBody}` : null,
  ].filter(Boolean).join('\n\n');
}

/** Everything the model receives besides the conversation: the server's rules, then the summary. */
export const buddyPreview = (summary: string) => `${BUDDY_RULES}\n\n${summary}`;
