import type { Holding } from '../types';
import { isDemoHolding } from '../data/seed';
import { describeTrade, type ActivityEntry } from './activity';
import { localISODate } from './earnings';

export const CASH_TICKERS = ['CASH', 'SPAXX', 'FCASH', 'CORE'];

/** Drops the float leftovers of share sums, so selling everything leaves exactly zero. */
export const roundShares = (n: number) => Math.round(n * 1e8) / 1e8;

/**
 * One row per ticker and account: shares add up, the cost is the weighted average and stays
 * unknown if any part is unknown. Returns the same array when there is nothing to merge.
 */
export function mergeDuplicates(holdings: Holding[]): Holding[] {
  const rows = new Map<string, Holding>();
  for (const h of holdings) {
    const key = JSON.stringify([h.ticker.toUpperCase(), h.account]);
    const first = rows.get(key);
    if (!first) { rows.set(key, h); continue; }
    const shares = roundShares(first.shares + h.shares);
    rows.set(key, {
      ...first,
      shares,
      costBasis: first.costBasis !== undefined && h.costBasis !== undefined && shares > 0
        ? (first.costBasis * first.shares + h.costBasis * h.shares) / shares
        : undefined,
      lastPrice: first.lastPrice || h.lastPrice,
      dayGainLoss: first.dayGainLoss !== undefined && h.dayGainLoss !== undefined ? first.dayGainLoss + h.dayGainLoss : undefined,
    });
  }
  return rows.size === holdings.length ? holdings : [...rows.values()];
}

const cashAfter = (cash: number, deltaShares: number, price: number) => Math.round((cash - deltaShares * price) * 100) / 100;

/** True when a buy would add a holding with no price to show: no account has one for this ticker. */
export function needsPrice(holdings: Holding[], ticker: string): boolean {
  const t = ticker.toUpperCase();
  return !CASH_TICKERS.includes(t) && !holdings.some(h => h.ticker.toUpperCase() === t && h.lastPrice);
}

/** True for a buy that costs more than the account's recorded cash, which then stays as it is. */
export function cashTooSmall(holdings: Holding[], ticker: string, account: string, deltaShares: number, price: number): boolean {
  const cash = holdings.find(h => h.assetType === 'cash' && h.account === account);
  return !CASH_TICKERS.includes(ticker.toUpperCase()) && !!cash && deltaShares > 0 && price > 0 && cashAfter(cash.shares, deltaShares, price) < 0;
}

/**
 * Apply a buy (deltaShares > 0) or sell (< 0) to a holding list. Updates shares, average cost
 * and, when a price is given, cash in the same account (skipped if it would go negative).
 * A trade dated before today does not replace the current price.
 * Returns the same array when nothing changes.
 */
export function applyTrade(
  holdings: Holding[],
  ticker: string,
  account: string,
  deltaShares: number,
  pricePerShare: number,
  newId: string,
  date?: string,
): Holding[] {
  const t = ticker.toUpperCase();
  const isCash = CASH_TICKERS.includes(t);
  let next = [...holdings];
  const idx = next.findIndex(h => h.ticker.toUpperCase() === t && h.account === account);

  if (idx === -1) {
    if (deltaShares <= 0) return holdings;
    next = [...next, {
      id: newId,
      ticker: t,
      shares: roundShares(deltaShares),
      costBasis: pricePerShare || undefined,
      lastPrice: isCash ? 1 : (pricePerShare || holdings.find(h => h.ticker.toUpperCase() === t && h.lastPrice)?.lastPrice || 0),
      account,
      assetType: isCash ? ('cash' as const) : ('stock' as const),
    }];
  } else {
    const h = next[idx];
    const newShares = roundShares(h.shares + deltaShares);
    if (newShares <= 0) {
      next = next.filter((_, i) => i !== idx);
    } else {
      // A buy with no price says nothing about cost, and an unknown cost stays unknown.
      const newCostBasis = deltaShares > 0 && pricePerShare > 0 && h.costBasis !== undefined
        ? (h.costBasis * h.shares + pricePerShare * deltaShares) / newShares
        : h.costBasis;
      const past = date !== undefined && date < localISODate();
      next = next.map((item, i) => i !== idx ? item : {
        ...item,
        shares: newShares,
        costBasis: newCostBasis,
        lastPrice: (past && item.lastPrice) || pricePerShare || item.lastPrice,
      });
    }
  }

  // Buy -> cash decreases; sell -> cash increases. No overdraft.
  if (pricePerShare > 0 && deltaShares !== 0 && !isCash) {
    const cashIdx = next.findIndex(h => h.assetType === 'cash' && h.account === account);
    if (cashIdx !== -1) {
      const newCashShares = cashAfter(next[cashIdx].shares, deltaShares, pricePerShare);
      if (newCashShares >= 0) {
        next = next.map((h, i) => i !== cashIdx ? h : { ...h, shares: newCashShares });
      }
    }
  }

  return next;
}

export interface Trade {
  ticker: string;
  account: string;
  deltaShares: number;
  /** 0 when no price was given. */
  price: number;
  date: string;
}

export function applyTrades(holdings: Holding[], trades: Trade[], newId: () => string): Holding[] {
  return trades.reduce((hs, t) => applyTrade(hs, t.ticker, t.account, t.deltaShares, t.price, newId(), t.date), holdings);
}

/** One log line per trade, none for demo holdings. Each has its own `at`, so it can be redated alone. */
export function tradeEntries(holdings: Holding[], trades: Trade[], at: number): ActivityEntry[] {
  return trades
    .filter(t => !holdings.some(h => h.ticker.toUpperCase() === t.ticker && h.account === t.account && isDemoHolding(h)))
    .map((t, i) => ({ at: at + i, text: describeTrade(t.ticker, t.deltaShares, t.price, t.account), date: t.date }));
}

/** How much the account's cash would change for this trade (0 when cash is not adjusted). */
export function cashChangeForTrade(
  holdings: Holding[],
  ticker: string,
  account: string,
  deltaShares: number,
  pricePerShare: number,
): number {
  const cash = (hs: Holding[]) => hs.find(h => h.assetType === 'cash' && h.account === account)?.shares ?? 0;
  return cash(applyTrade(holdings, ticker, account, deltaShares, pricePerShare, 'preview')) - cash(holdings);
}

/** Update the holding for ticker+account, or create it from the patch when there is none. */
export function upsertHolding(holdings: Holding[], ticker: string, account: string, patch: Partial<Holding>, newId: string): Holding[] {
  const t = ticker.toUpperCase();
  const idx = holdings.findIndex(h => h.ticker.toUpperCase() === t && h.account === account);
  if (idx !== -1) return holdings.map((h, i) => i === idx ? { ...h, ...patch } : h);
  const isCash = CASH_TICKERS.includes(t);
  return [...holdings, {
    id: newId,
    ticker: t,
    account,
    shares: patch.shares ?? 0,
    costBasis: patch.costBasis,
    lastPrice: isCash ? 1 : (patch.lastPrice ?? patch.costBasis ?? 0),
    assetType: isCash ? 'cash' as const : 'stock' as const,
  }];
}
