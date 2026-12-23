import type { Holding } from '../types';
import { localISODate } from './earnings';

export const MAX_ACTIVITY = 200;

export interface ActivityEntry {
  at: number;
  text: string;
  /** Trade day (YYYY-MM-DD, local). Without it the entry shows the day it was recorded. */
  date?: string;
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

export function describeAddition(ticker: string, account: string, shares: number): string {
  return `Added ${ticker.toUpperCase()} to ${account}: ${num(shares)} shares`;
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

export function removeActivity(log: ActivityEntry[], entries: ActivityEntry[]): ActivityEntry[] {
  return log.filter(e => !entries.some(x => x.at === e.at && x.text === e.text));
}

// Anything earlier is a typo, such as a two-digit year.
export const MIN_TRADE_DATE = '1970-01-01';

/** A full calendar day from MIN_TRADE_DATE up to today. */
export function isTradeDate(date: string, today = localISODate()): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= MIN_TRADE_DATE && date <= today;
}

// With a time part the day is read as local; a bare YYYY-MM-DD would be read as UTC.
export function entryDay({ at, date }: ActivityEntry): Date {
  return new Date(date ? `${date}T00:00` : at);
}

/** Only the date changes: `at` and `text` still identify the entry for Undo. */
export function redateActivity(log: ActivityEntry[], { at, text }: ActivityEntry, date: string): ActivityEntry[] {
  return log.map(e => (e.at === at && e.text === text ? { ...e, date } : e));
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
