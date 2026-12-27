// The sums behind "Update cash". A cash line holds dollars as shares at a price of 1.
import type { Holding } from '../types';
import { parseAmount } from './number';

export type CashMode = 'set' | 'add' | 'takeOut';

const toCents = (n: number) => Math.round(n * 100) / 100;

export const cashLines = (holdings: Holding[], account: string) =>
  holdings.filter(h => h.account === account && h.assetType === 'cash');

export const cashIn = (holdings: Holding[], account: string) =>
  toCents(cashLines(holdings, account).reduce((s, h) => s + h.shares, 0));

/** The preferred account, else the first with cash, else the first. */
export const defaultCashAccount = (holdings: Holding[], accounts: string[], preferred: string) =>
  accounts.includes(preferred) ? preferred : accounts.find(a => cashIn(holdings, a) > 0) ?? accounts[0];

/** Dollars to the cent; null as for parseAmount. */
export function parseCash(text: string): number | null {
  const n = parseAmount(text);
  return n === null ? null : toCents(n);
}

export type CashEntryMode = 'flat' | 'pct';

/** The dollars to record for an imported account, from a flat amount or a percentage of its cash; null while empty. */
export function cashToInvest(text: string, mode: CashEntryMode, total: number): number | 'invalid' | 'over100' | null {
  if (!text.trim()) return null;
  const n = parseAmount(text);
  if (n === null) return 'invalid';
  if (mode === 'flat') return n;
  return n > 100 ? 'over100' : (n / 100) * total;
}

/** The new total; null while there is nothing to save (empty or unchanged). */
export function newCash(now: number, mode: CashMode, text: string): number | 'invalid' | 'tooMuch' | null {
  if (!text.trim()) return null;
  const amount = parseCash(text);
  if (amount === null) return 'invalid';
  const total = toCents(mode === 'set' ? amount : mode === 'add' ? now + amount : now - amount);
  if (total < 0) return 'tooMuch';
  return total === now ? null : total;
}

/**
 * Makes the account's cash lines add up to `total`: more goes on the first line, less comes off them
 * in order. An account with no cash line gets a CASH line with `newId`.
 */
export function setCash(holdings: Holding[], account: string, total: number, newId: string): Holding[] {
  const lines = cashLines(holdings, account);
  if (lines.length === 0) {
    return [...holdings, { id: newId, ticker: 'CASH', account, shares: total, lastPrice: 1, assetType: 'cash' }];
  }
  let change = total - cashIn(holdings, account);
  return holdings.map(h => {
    if (!lines.includes(h)) return h;
    const shares = toCents(Math.max(0, h.shares + change));
    change -= shares - h.shares;
    return shares === h.shares ? h : { ...h, shares };
  });
}
