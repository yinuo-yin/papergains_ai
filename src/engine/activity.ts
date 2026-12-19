import type { Holding } from '../types';

export const MAX_ACTIVITY = 200;

export interface ActivityEntry {
  at: number;
  text: string;
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function describeTrade(ticker: string, deltaShares: number, price: number, account: string): string {
  const verb = deltaShares > 0 ? 'Bought' : 'Sold';
  const at = price > 0 ? ` at ${money(price)}` : '';
  return `${verb} ${num(Math.abs(deltaShares))} ${ticker.toUpperCase()}${at} in ${account}`;
}

export function describeEdit(ticker: string, account: string, shares: number): string {
  return `Edited ${ticker.toUpperCase()} in ${account}: now ${num(shares)} shares`;
}

export function describeRemoval(ticker: string, account: string | null): string {
  return `Removed ${ticker.toUpperCase()} from ${account ?? 'all accounts'}`;
}

export function describeAccountRemoval(account: string, count: number): string {
  return `Removed account ${account} (${count} ${count === 1 ? 'holding' : 'holdings'})`;
}

export function describeRename(from: string, to: string): string {
  return `Renamed ${from} to ${to}`;
}

/** Newest first, oldest dropped past the cap. */
export function appendActivity(log: ActivityEntry[], entry: ActivityEntry): ActivityEntry[] {
  return [entry, ...log].slice(0, MAX_ACTIVITY);
}

export interface AccountDiff {
  added: number;
  soldOut: number;
  changed: number;
}

const sameLot = (a: Holding, b: Holding) => a.shares === b.shares && a.costBasis === b.costBasis;

/** What replacing an account's holdings does, matched by ticker (prices alone do not count). */
export function diffAccount(before: Holding[], after: Holding[]): AccountDiff {
  const old = new Map(before.map(h => [h.ticker.toUpperCase(), h]));
  const now = new Map(after.map(h => [h.ticker.toUpperCase(), h]));
  let added = 0, changed = 0;
  for (const [t, h] of now) {
    const prev = old.get(t);
    if (!prev) added++;
    else if (!sameLot(prev, h)) changed++;
  }
  return { added, soldOut: [...old.keys()].filter(t => !now.has(t)).length, changed };
}

function describeDiff({ added, soldOut, changed }: AccountDiff): string {
  const parts = [
    added && `${added} new`,
    soldOut && `${soldOut} sold out`,
    changed && `${changed} changed`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'no changes';
}

export function describeImport(imports: { account: string; diff: AccountDiff }[]): string {
  if (imports.length === 1) return `${imports[0].account} import: ${describeDiff(imports[0].diff)}`;
  return `Import: ${imports.map(i => `${i.account} ${describeDiff(i.diff)}`).join('; ')}`;
}
