import type {
  Holding,
  Quote,
  Position,
  AccountSplit,
  PortfolioSnapshot,
  SectorWeight,
  AccountWeight,
} from '../types';
import { getSector } from '../data/sectorMap';
import { getCompanyName } from '../data/companyNames';
import { isKnownETF } from '../data/etfSet';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Resolve the price to use for a holding (quote > lastPrice > 0). */
export function resolvePrice(holding: Holding, quotes: Record<string, Quote>): number {
  const q = quotes[holding.ticker.toUpperCase()];
  if (q && q.price > 0) return q.price;
  return holding.lastPrice ?? 0;
}

/** Round to 4 decimal places to avoid float noise. */
function r4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// ── Per-position computation ──────────────────────────────────────────────────

/**
 * Consolidate a list of holdings into Position[].
 * Holdings with the same ticker are merged into one Position
 * (summing shares/values, with per-account breakdown).
 * `totalPortfolioValue` is used to compute weightPct.
 */
export function consolidateHoldings(
  holdings: Holding[],
  quotes: Record<string, Quote>,
): Position[] {
  const map = new Map<string, {
    ticker: string;
    name?: string;
    assetType: Holding['assetType'];
    totalShares: number;
    totalMarketValue: number;
    totalCost: number | undefined;
    costBasisKnown: boolean;
    priceKnown: boolean;
    totalDayGainLoss: number | undefined;
    accounts: Map<string, AccountSplit>;
  }>();

  for (const h of holdings) {
    const key = h.ticker.toUpperCase();
    const price = resolvePrice(h, quotes);
    const mv = h.shares * price;
    const totalCostForHolding =
      h.costBasis !== undefined ? h.costBasis * h.shares : undefined;

    if (!map.has(key)) {
      map.set(key, {
        ticker: key,
        name: h.name,
        assetType: h.assetType,
        totalShares: 0,
        totalMarketValue: 0,
        totalCost: undefined,
        costBasisKnown: true,
        priceKnown: true,
        totalDayGainLoss: undefined,
        accounts: new Map(),
      });
    }

    const entry = map.get(key)!;
    entry.totalShares = r4(entry.totalShares + h.shares);
    entry.totalMarketValue = r4(entry.totalMarketValue + mv);

    if (price <= 0) entry.priceKnown = false;

    // One lot of unknown cost makes the whole position's cost unknown; a partial sum would show a false gain.
    if (totalCostForHolding === undefined) entry.costBasisKnown = false;
    else entry.totalCost = r4((entry.totalCost ?? 0) + totalCostForHolding);

    // A live quote replaces the figure saved at import, which goes stale.
    const quote = h.assetType === 'cash' ? undefined : quotes[key];
    const day = quote ? mv - mv / (1 + quote.changePct / 100) : h.dayGainLoss;
    if (day !== undefined) entry.totalDayGainLoss = r4((entry.totalDayGainLoss ?? 0) + day);

    // Accumulate per-account split
    const existing = entry.accounts.get(h.account);
    if (existing) {
      existing.shares = r4(existing.shares + h.shares);
      existing.marketValue = r4(existing.marketValue + mv);
    } else {
      entry.accounts.set(h.account, {
        account: h.account,
        shares: h.shares,
        marketValue: r4(mv),
      });
    }
  }

  // Compute total portfolio value for weight calculation
  let totalValue = 0;
  for (const entry of map.values()) {
    totalValue += entry.totalMarketValue;
  }

  const positions: Position[] = [];
  for (const entry of map.values()) {
    const totalCost = entry.costBasisKnown ? entry.totalCost : undefined;
    // Without a price the value counts as 0, which would read as a total loss.
    const totalGainLoss =
      totalCost !== undefined && entry.priceKnown ? r4(entry.totalMarketValue - totalCost) : undefined;
    const gainLossPct =
      totalGainLoss !== undefined && totalCost! > 0
        ? r4((totalGainLoss / totalCost!) * 100)
        : undefined;

    const price = (() => {
      // Best price: from quotes, then back-derive from holdings
      const q = quotes[entry.ticker];
      if (q?.price) return q.price;
      // fall back to simple average of lastPrice across all holdings for this ticker
      const relevant = holdings.filter(h => h.ticker.toUpperCase() === entry.ticker);
      const prices = relevant.map(h => h.lastPrice).filter((p): p is number => p !== undefined);
      return prices.length > 0 ? prices[0] : 0;
    })();

    positions.push({
      ticker: entry.ticker,
      name: entry.name ?? getCompanyName(entry.ticker),
      shares: entry.totalShares,
      lastPrice: price,
      marketValue: entry.totalMarketValue,
      weightPct: totalValue > 0 ? r4((entry.totalMarketValue / totalValue) * 100) : 0,
      costBasis: entry.costBasisKnown && entry.totalShares > 0
        ? r4(entry.totalCost! / entry.totalShares)
        : undefined,
      totalCost,
      totalGainLoss,
      gainLossPct,
      dayGainLoss: entry.totalDayGainLoss,
      assetType: entry.assetType,
      accounts: Array.from(entry.accounts.values()),
    });
  }

  // Sort by market value descending
  return positions.sort((a, b) => b.marketValue - a.marketValue);
}

// ── Sector weights ────────────────────────────────────────────────────────────

export function computeSectorWeights(positions: Position[]): SectorWeight[] {
  const totalValue = positions.reduce((s, p) => s + p.marketValue, 0);
  const map = new Map<string, number>();

  for (const pos of positions) {
    // Cash positions get their own dedicated "Cash" sector
    const sector = pos.assetType === 'cash' ? 'Cash' : getSector(pos.ticker);
    map.set(sector, (map.get(sector) ?? 0) + pos.marketValue);
  }

  const weights: SectorWeight[] = [];
  for (const [sector, value] of map.entries()) {
    weights.push({
      sector,
      weightPct: totalValue > 0 ? r4((value / totalValue) * 100) : 0,
    });
  }

  return weights.sort((a, b) => b.weightPct - a.weightPct);
}

// ── Account weights ───────────────────────────────────────────────────────────

export function computeAccountWeights(
  holdings: Holding[],
  quotes: Record<string, Quote>,
): AccountWeight[] {
  const map = new Map<string, number>();

  for (const h of holdings) {
    const price = resolvePrice(h, quotes);
    const mv = h.shares * price;
    map.set(h.account, (map.get(h.account) ?? 0) + mv);
  }

  const totalValue = Array.from(map.values()).reduce((s, v) => s + v, 0);

  return Array.from(map.entries())
    .map(([account, value]) => ({
      account,
      value: r4(value),
      weightPct: totalValue > 0 ? r4((value / totalValue) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

// ── Concentration flags ───────────────────────────────────────────────────────

const SECTOR_THRESHOLD = 40;   // % — flag if any sector exceeds this
const POSITION_THRESHOLD = 20; // % — flag if any single position exceeds this

export function computeConcentrationFlags(
  positions: Position[],
  sectorWeights: SectorWeight[],
): string[] {
  const flags: string[] = [];

  for (const sw of sectorWeights) {
    if (sw.sector === 'Cash') continue; // cash weight is a liquidity choice, not concentration risk
    if (sw.weightPct >= SECTOR_THRESHOLD) {
      flags.push(
        `${sw.sector} at ${sw.weightPct.toFixed(1)}% — exceeds ${SECTOR_THRESHOLD}% threshold`,
      );
    }
  }

  for (const pos of positions) {
    if (pos.assetType === 'cash') continue;
    if (pos.assetType === 'etf' || isKnownETF(pos.ticker)) continue; // ETFs are internally diversified
    if (pos.weightPct >= POSITION_THRESHOLD) {
      flags.push(
        `${pos.ticker} is ${pos.weightPct.toFixed(1)}% of portfolio — large single-stock position`,
      );
    }
  }

  return flags;
}

// ── Top-level snapshot builder ────────────────────────────────────────────────

/**
 * Build a full PortfolioSnapshot from raw holdings + cached quotes.
 * This is the single entry point the UI and export prompt call.
 */
export function buildSnapshot(
  holdings: Holding[],
  quotes: Record<string, Quote>,
): PortfolioSnapshot {
  if (holdings.length === 0) {
    return {
      asOf: new Date().toISOString().split('T')[0],
      totalValue: 0,
      dayPnL: null,
      dayPnLPct: null,
      totalPnL: null,
      totalPnLPct: null,
      investedCost: null,
      investedPnL: null,
      investedPnLPct: null,
      investedWithoutCost: 0,
      investedWithoutQuote: 0,
      dayWithoutQuote: 0,
      positions: [],
      sectorWeights: [],
      concentrationFlags: [],
      accounts: [],
    };
  }

  const positions = consolidateHoldings(holdings, quotes);
  const totalValue = positions.reduce((s, p) => s + p.marketValue, 0);

  // P&L: only if all positions have cost data and a price
  const positionsWithCost = positions.filter(p => p.totalGainLoss !== undefined);
  const totalCost =
    positionsWithCost.length === positions.length
      ? positionsWithCost.reduce((s, p) => s + p.totalCost!, 0)
      : null;

  const totalPnL = totalCost !== null ? r4(totalValue - totalCost) : null;
  const totalPnLPct =
    totalCost !== null && totalCost > 0
      ? r4((totalPnL! / totalCost) * 100)
      : null;

  // Day P&L is the sum of the rows'. It is unknown only when quotes are missing and no row has a figure.
  // Cash (SPAXX, CASH, etc.) never has quotes, so it is left out of the "all quoted" check.
  const allQuoted = holdings.every(h => h.assetType === 'cash' || quotes[h.ticker.toUpperCase()] !== undefined);
  const dayPnL = allQuoted || positions.some(p => p.dayGainLoss !== undefined)
    ? r4(positions.reduce((s, p) => s + (p.dayGainLoss ?? 0), 0))
    : null;
  const dayPnLPct = dayPnL !== null && totalValue > 0 ? r4((dayPnL / totalValue) * 100) : null;

  // Invested metrics: non-cash positions that have a cost and a price
  const nonCash = positions.filter(p => p.assetType !== 'cash');
  const costed = nonCash.filter(p => p.totalGainLoss !== undefined);
  const investedCost = costed.length > 0 ? r4(costed.reduce((s, p) => s + p.totalCost!, 0)) : null;
  const investedPnL = investedCost !== null ? r4(costed.reduce((s, p) => s + p.marketValue, 0) - investedCost) : null;
  const investedPnLPct =
    investedCost !== null && investedCost > 0
      ? r4((investedPnL! / investedCost) * 100)
      : null;

  const sectorWeights = computeSectorWeights(positions);
  const concentrationFlags = computeConcentrationFlags(positions, sectorWeights);
  const accounts = computeAccountWeights(holdings, quotes);

  return {
    asOf: new Date().toISOString().split('T')[0],
    totalValue: r4(totalValue),
    dayPnL,
    dayPnLPct,
    totalPnL,
    totalPnLPct,
    investedCost,
    investedPnL,
    investedPnLPct,
    investedWithoutCost: nonCash.filter(p => p.totalCost === undefined).length,
    investedWithoutQuote: nonCash.filter(p => p.totalCost !== undefined && p.totalGainLoss === undefined).length,
    dayWithoutQuote: nonCash.filter(p => p.dayGainLoss === undefined).length,
    positions,
    sectorWeights,
    concentrationFlags,
    accounts,
  };
}
