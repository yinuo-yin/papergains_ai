import type {
  PricePoint,
  SignalConfig,
  PositionSignal,
  AssetType,
  ReferenceQuality,
  ChaseSignal,
  HoldingBucket,
} from '../types';
import { daysBetween, localISODate } from './earnings';

// ── Helpers ───────────────────────────────────────────────────────────────────

function sma(history: PricePoint[], n: number): number {
  const slice = history.slice(-n);
  if (slice.length === 0) return 0;
  return slice.reduce((s, d) => s + d.adjClose, 0) / slice.length;
}

/**
 * Rolling-window local high with spike guard.
 *
 * "Local high" = max adjusted close over the last refLookbackDays,
 * excluding the most recent refExcludeRecentDays so a fresh spike
 * can't instantly become its own baseline.
 */
export function computeReferenceHigh(
  history: PricePoint[],
  cfg: SignalConfig,
): { high: number; quality: ReferenceQuality; inflated: boolean } {
  if (history.length === 0) {
    return { high: 0, quality: 'fallback', inflated: false };
  }

  // Exclude most recent N days
  const usable = history.slice(0, Math.max(0, history.length - cfg.refExcludeRecentDays));
  if (usable.length === 0) {
    return { high: history[history.length - 1].adjClose, quality: 'limited', inflated: false };
  }

  // Rolling window
  const window = usable.slice(-cfg.refLookbackDays);
  const quality: ReferenceQuality = window.length >= cfg.refLookbackDays ? 'full' : 'limited';

  const high = Math.max(...window.map(d => d.adjClose));

  // Spike guard: find the index of the high, check 50-day SMA at that point
  const highIdx = usable.findLastIndex(d => d.adjClose === high);
  const historyAtHigh = usable.slice(0, highIdx + 1);
  const smaAtHigh = sma(historyAtHigh, cfg.spikeGuardSmaDays);
  const inflated = smaAtHigh > 0 && high > cfg.spikeGuardMult * smaAtHigh;

  return { high, quality, inflated };
}

/** Whether an asset type is eligible for cash-flow dip-buy signals. */
export function isCashFlowEligible(assetType: AssetType): boolean {
  return assetType === 'stock' || assetType === 'etf' || assetType === 'etf_broad';
}

// ── Main signal computation ───────────────────────────────────────────────────

export interface SignalInput {
  ticker: string;
  assetType: AssetType;
  bucket: HoldingBucket | null;
  thesisIntact: boolean;
  currentPrice: number;
  history: PricePoint[];          // sorted ascending by date
  /** YYYY-MM-DD of the next report, if known. */
  earningsDate: string | null;
  fallbackHigh?: number;          // Finnhub 52-week high, used when history is empty
}

/** What the price is measured against, plus the earnings date: everything that does not move with the price. */
type Reference = Pick<PositionSignal, 'ticker' | 'referenceHigh' | 'referenceQuality' | 'referenceInflated' | 'earningsDate'>;
type Current = Pick<SignalInput, 'assetType' | 'bucket' | 'thesisIntact' | 'currentPrice'>;

function assess(ref: Reference, { assetType, bucket, thesisIntact, currentPrice }: Current, cfg: SignalConfig): PositionSignal {
  const { ticker, referenceHigh, referenceInflated, earningsDate } = ref;
  // Counted from today's local date at each look, as the Earnings tab does; a past report drops out.
  const days = earningsDate ? daysBetween(localISODate(), earningsDate) : -1;
  const daysToEarnings = days >= 0 ? days : null;
  // Without a high or a price there is nothing to compare, so no signal of any kind.
  const known = referenceHigh > 0 && currentPrice > 0;
  const referenceQuality = known ? ref.referenceQuality : 'none';

  const drawdown  = known ? (currentPrice - referenceHigh) / referenceHigh : 0;
  const proximity = known ? (referenceHigh - currentPrice) / referenceHigh : 0;

  // Don't-chase signal
  const nearHigh = known && proximity <= cfg.chaseProximity;
  const earnSoon = daysToEarnings !== null && daysToEarnings <= cfg.earningsWindowDays;
  const chase: ChaseSignal =
    nearHigh && earnSoon ? 'high_into_earnings' :
    nearHigh             ? 'near_high'          : 'ok';

  // Drawdown tier: pick the deepest (most negative) tier whose threshold is met.
  // Sort most-negative-first, take the first match — avoids overwriting with a shallower tier.
  const sortedTiers = [...cfg.drawdownTiers].sort((a, b) => a.threshold - b.threshold);
  const triggeredTier = sortedTiers.find(tier => drawdown <= tier.threshold);
  const drawdownState = triggeredTier?.label ?? 'normal';

  // Dry-powder eligibility: all 5 gates must pass
  const deepestThreshold = sortedTiers.length > 0 ? sortedTiers[0].threshold : -Infinity;
  const cashFlowEligible = isCashFlowEligible(assetType);
  const eligibleForDryPowder =
    known &&
    drawdown <= deepestThreshold &&
    bucket === 'dip-buy' &&
    cashFlowEligible &&
    thesisIntact &&
    !referenceInflated;

  return {
    ticker,
    currentPrice,
    referenceHigh,
    drawdown,
    proximity,
    referenceInflated,
    referenceQuality,
    chase,
    drawdownState,
    cashFlowEligible,
    eligibleForDryPowder,
    daysToEarnings,
    earningsDate,
    computedAt: Date.now(),
  };
}

export function computeSignal(input: SignalInput, cfg: SignalConfig): PositionSignal {
  const { ticker, history, earningsDate } = input;
  const ref = history.length >= 10
    ? computeReferenceHigh(history, cfg)
    : { high: input.fallbackHigh ?? 0, quality: 'fallback' as const, inflated: false };
  return assess({
    ticker, earningsDate,
    referenceHigh: ref.high, referenceQuality: ref.quality, referenceInflated: ref.inflated,
  }, input, cfg);
}

/** A saved signal judged at today's price, decision and settings. Needs no history or network. */
export function repriceSignal(signal: PositionSignal, current: Current, cfg: SignalConfig): PositionSignal {
  return { ...assess(signal, current, cfg), computedAt: signal.computedAt };
}
