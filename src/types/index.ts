// ── Core domain types ─────────────────────────────────────────────────────────

export type Account = string; // e.g. 'Taxable', 'Roth', or any free-form name
export type AssetType =
  | 'stock'
  | 'etf'           // broad market ETF (VOO, QQQM, SCHD, etc.) — eligible for dip-buy signals
  | 'etf_broad'     // explicit alias for etf
  | 'commodity'     // GLD, SLV, USO, etc. — NOT eligible (down ≠ cheap)
  | 'crypto'        // IBIT, FBTC, etc. — NOT eligible
  | 'thematic_basket' // URA, ARKK, sector bets — NOT eligible
  | 'cash';

export interface Holding {
  id: string;
  ticker: string;         // normalized: uppercase, trimmed
  name?: string;          // display name (from CSV or manual)
  shares: number;
  costBasis?: number;     // per-share average cost basis (optional)
  lastPrice?: number;     // last known price (from CSV or quote API)
  dayGainLoss?: number;   // today's $ gain/loss (from CSV or quote API)
  dayGainLossPct?: number;// today's % gain/loss
  account: Account;
  assetType: AssetType;
}

// ── Quote cache (future: populated by quote API) ──────────────────────────────

export interface Quote {
  ticker: string;
  price: number;
  changePct: number;      // today's % change
  asOf: number;           // unix timestamp ms
}

// ── Computed position (Holding + derived numbers) ────────────────────────────

export interface Position {
  ticker: string;
  name?: string;
  shares: number;
  costBasis?: number;     // per-share
  lastPrice: number;
  marketValue: number;
  weightPct: number;      // % of portfolio total
  totalCost?: number;     // costBasis * shares
  totalGainLoss?: number; // marketValue - totalCost
  gainLossPct?: number;   // totalGainLoss / totalCost * 100
  dayGainLoss?: number;   // today's $ gain/loss (summed across accounts)
  dayGainLossPct?: number;// today's % gain/loss (from CSV or quote API)
  assetType: AssetType;
  accounts: AccountSplit[]; // per-account breakdown (for consolidated view)
}

export interface AccountSplit {
  account: Account;
  shares: number;
  marketValue: number;
}

// ── Portfolio snapshot (output of calc engine; also fed to LLM export) ───────

export interface PortfolioSnapshot {
  asOf: string;           // ISO date string
  totalValue: number;
  dayPnL: number | null;  // null until quote API is wired
  dayPnLPct: number | null;
  dayWithoutQuote: number; // non-cash positions the day figures leave out
  totalPnL: number | null;
  totalPnLPct: number | null;
  // Non-cash invested metrics
  investedCost: number | null;   // total cost basis of non-cash positions that have a cost
  investedWithoutCost: number;   // non-cash positions left out of the invested figures for lack of a cost
  investedWithoutQuote: number; // those with a cost, left out for lack of a price
  investedPnL: number | null;    // P&L on invested positions only
  investedPnLPct: number | null; // % return on invested capital (ex-cash)
  positions: Position[];
  sectorWeights: SectorWeight[];
  concentrationFlags: string[];
  accounts: AccountWeight[];
}

export interface SectorWeight {
  sector: string;
  weightPct: number;
}

export interface AccountWeight {
  account: Account;
  value: number;
  weightPct: number;
}

// ── Watchlist / decision buckets ─────────────────────────────────────────────

/** Buckets for existing holdings (Add Watch uses WatchItem instead) */
export type HoldingBucket = 'add' | 'dip-buy' | 'hold' | 'exit-watch';

/** A ticker NOT yet in the portfolio that the user is watching to buy */
export interface WatchItem {
  id: string;
  ticker: string;
  note?: string;
  addedAt: number;
}

// ── User investment profile ───────────────────────────────────────────────────

export interface ProfileAnswers {
  goal: string;       // Q1: time horizon + purpose
  style: string;      // Q2: risk tolerance / investing style
  rules: string;      // Q3: hard constraints
  other: string;      // Q4: optional free text
  updatedAt: number;  // unix timestamp ms
}

export interface UserProfile {
  global: ProfileAnswers | null;              // cross-account philosophy
  accounts: Record<string, ProfileAnswers>;   // per-account overrides
}

// ── Signals ───────────────────────────────────────────────────────────────────

export interface DrawdownTier {
  label: string;
  threshold: number; // e.g. -0.15 means -15%
  color: string;     // css color string
}

export interface SignalConfig {
  drawdownTiers: DrawdownTier[];   // ordered; deepest threshold = trigger
  chaseProximity: number;          // default 0.05
  earningsWindowDays: number;      // default 14
  refLookbackDays: number;         // default 126 (~6 months)
  refExcludeRecentDays: number;    // default 3
  spikeGuardMult: number;          // default 1.40
  spikeGuardSmaDays: number;       // default 50
}

export const DEFAULT_SIGNAL_CONFIG: SignalConfig = {
  drawdownTiers: [
    { label: 'watch',       threshold: -0.15, color: '#A21CAF' },
    { label: 'approaching', threshold: -0.20, color: '#F08C00' },
    { label: 'trigger',     threshold: -0.30, color: '#D62828' },
  ],
  chaseProximity: 0.05,
  earningsWindowDays: 14,
  refLookbackDays: 126,
  refExcludeRecentDays: 3,
  spikeGuardMult: 1.40,
  spikeGuardSmaDays: 50,
};

/** Colors for the don't-chase signals. Every signal state has its own clearly different hue. */
export const CHASE_COLORS = {
  nearHigh:          '#2F7A1F', // green — at/near the local high
  highIntoEarnings:  '#1F5FBF', // blue — near high AND earnings soon
} as const;

export interface PricePoint {
  date: string;      // YYYY-MM-DD
  adjClose: number;
}

export type ReferenceQuality = 'full' | 'limited' | 'fallback' | 'none';
export type ChaseSignal = 'ok' | 'near_high' | 'high_into_earnings';

export interface PositionSignal {
  ticker: string;
  currentPrice: number;
  referenceHigh: number;
  drawdown: number;              // (currentPrice - refHigh) / refHigh, negative = below high
  proximity: number;             // (refHigh - currentPrice) / refHigh, 0 = at the high
  referenceInflated: boolean;
  referenceQuality: ReferenceQuality;
  chase: ChaseSignal;
  drawdownState: string;         // 'normal' or tier label
  cashFlowEligible: boolean;
  eligibleForDryPowder: boolean;
  daysToEarnings: number | null;
  earningsDate: string | null;
  computedAt: number;            // unix timestamp ms
}

// ── Storage envelope ─────────────────────────────────────────────────────────

export interface StoredPortfolio {
  userId: string;
  holdings: Holding[];
  quotes: Record<string, Quote>;
  dryPowder: Record<string, number> | null;  // §4.2.2 option (c) — keyed by account name; never mixed into calculations
  updatedAt: number;         // unix timestamp ms
}

// ── Earnings & analyst consensus ─────────────────────────────────────────────

/** When the company reports: before market open, after market close, during market hours, or unknown. */
export type EarningsHour = 'bmo' | 'amc' | 'dmh' | null;

/** One earnings report from the Finnhub earnings calendar. */
export interface EarningsEvent {
  date: string;                   // YYYY-MM-DD
  hour: EarningsHour;
  year: number;                   // fiscal year
  quarter: number;                // fiscal quarter
  epsEstimate: number | null;     // consensus EPS
  epsActual: number | null;       // null until reported
  revenueEstimate: number | null; // consensus revenue, $
  revenueActual: number | null;
}

/** One past quarter of EPS: reported vs consensus. */
export interface EpsQuarter {
  period: string;                 // fiscal period end, YYYY-MM-DD
  year: number;
  quarter: number;
  actual: number | null;
  estimate: number | null;
  surprisePct: number | null;     // computed in code: (actual - estimate) / |estimate| * 100
}

/** Analyst rating counts for one month. */
export interface AnalystTrend {
  period: string;                 // YYYY-MM-DD (first of month)
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

/** Everything cached about one ticker's earnings. Each part has its own fetch time. */
export interface TickerEarnings {
  ticker: string;
  next: EarningsEvent | null;     // next report on or after today
  last: EarningsEvent | null;     // most recent report before today (within the calendar window)
  calendarFetchedAt: number | null;
  history: EpsQuarter[];          // oldest → newest
  historyFetchedAt: number | null;
  analyst: AnalystTrend[];        // newest → oldest
  analystFetchedAt: number | null;
}

/** Cached market data for a watched ticker. Never stored in the portfolio. */
export interface WatchData {
  ticker: string;
  name?: string;
  price: number;
  changePct: number;
  low52?: number;
  high52?: number;
  fetchedAt: number;   // unix ms; freshness is judged on this, not on the quote's own timestamp
}
