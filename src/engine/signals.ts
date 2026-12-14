import type {
  PricePoint,
  SignalConfig,
  PositionSignal,
  AssetType,
  ReferenceQuality,
  ChaseSignal,
  HoldingBucket,
} from '../types';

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
  daysToEarnings: number | null;
  fallbackHigh?: number;          // Finnhub 52-week high, used when history is empty
}

export function computeSignal(input: SignalInput, cfg: SignalConfig): PositionSignal {
  const { ticker, assetType, bucket, thesisIntact, currentPrice, history, daysToEarnings } = input;

  let referenceHigh: number;
  let referenceQuality: ReferenceQuality;
  let referenceInflated: boolean;

  if (history.length >= 10) {
    const ref = computeReferenceHigh(history, cfg);
    referenceHigh   = ref.high;
    referenceQuality = ref.quality;
    referenceInflated = ref.inflated;
  } else if (input.fallbackHigh && input.fallbackHigh > 0) {
    referenceHigh    = input.fallbackHigh;
    referenceQuality = 'fallback';
    referenceInflated = false;
  } else {
    referenceHigh    = currentPrice;
    referenceQuality = 'fallback';
    referenceInflated = false;
  }

  const drawdown  = referenceHigh > 0 ? (currentPrice - referenceHigh) / referenceHigh : 0;
  const proximity = referenceHigh > 0 ? (referenceHigh - currentPrice) / referenceHigh : 0;

  // Don't-chase signal
  const nearHigh = proximity <= cfg.chaseProximity;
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
    drawdown <= deepestThreshold &&
    bucket === 'dip-buy' &&
    cashFlowEligible &&
    thesisIntact &&
    !referenceInflated;

  // Earnings date string
  const earningsDate: string | null =
    daysToEarnings !== null
      ? new Date(Date.now() + daysToEarnings * 86400000).toISOString().split('T')[0]
      : null;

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
