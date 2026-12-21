import type { Holding } from '../types';

const CASH_TICKERS = ['CASH', 'SPAXX', 'FCASH', 'CORE'];

/**
 * Apply a buy (deltaShares > 0) or sell (< 0) to a holding list. Updates shares, average cost
 * and, when a price is given, cash in the same account (skipped if it would go negative).
 * Returns the same array when nothing changes.
 */
export function applyTrade(
  holdings: Holding[],
  ticker: string,
  account: string,
  deltaShares: number,
  pricePerShare: number,
  newId: string,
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
      shares: deltaShares,
      costBasis: pricePerShare || undefined,
      lastPrice: isCash ? 1 : (pricePerShare || 0),
      account,
      assetType: isCash ? ('cash' as const) : ('stock' as const),
    }];
  } else {
    const h = next[idx];
    const newShares = h.shares + deltaShares;
    if (newShares <= 0) {
      next = next.filter((_, i) => i !== idx);
    } else {
      const newCostBasis = deltaShares > 0
        ? ((h.costBasis ?? 0) * h.shares + pricePerShare * deltaShares) / newShares
        : h.costBasis;
      next = next.map((item, i) => i !== idx ? item : {
        ...item,
        shares: newShares,
        costBasis: newCostBasis,
        lastPrice: pricePerShare || item.lastPrice,
      });
    }
  }

  // Buy -> cash decreases; sell -> cash increases. No overdraft.
  if (pricePerShare > 0 && deltaShares !== 0 && !isCash) {
    const cashIdx = next.findIndex(h => h.assetType === 'cash' && h.account === account);
    if (cashIdx !== -1) {
      const newCashShares = next[cashIdx].shares - deltaShares * pricePerShare;
      if (newCashShares >= 0) {
        next = next.map((h, i) => i !== cashIdx ? h : { ...h, shares: newCashShares });
      }
    }
  }

  return next;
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
