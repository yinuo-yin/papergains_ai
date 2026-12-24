import type { Holding } from '../types';
import { localISODate } from './earnings';
import { locale, t, usd } from '../i18n';

export const MAX_ACTIVITY = 200;

export interface ActivityEntry {
  at: number;
  text: string;
  /** Trade day (YYYY-MM-DD, local). Without it the entry shows the day it was recorded. */
  date?: string;
}

const num = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 4 });

// New entries are written in the language in use; stored ones are never rewritten.

export function describeTrade(ticker: string, deltaShares: number, price: number, account: string): string {
  return t().activity.trade(deltaShares > 0, num(Math.abs(deltaShares)), ticker.toUpperCase(), price > 0 ? usd(price) : null, account);
}

export function describeEdit(ticker: string, account: string, shares: number): string {
  return t().activity.edit(ticker.toUpperCase(), account, num(shares));
}

export function describeAddition(ticker: string, account: string, shares: number): string {
  return t().activity.addition(ticker.toUpperCase(), account, num(shares));
}

export function describeRemoval(ticker: string, account: string | null): string {
  return t().activity.removal(ticker.toUpperCase(), account);
}

export function describeAccountRemoval(account: string, count: number): string {
  return t().activity.accountRemoval(account, count);
}

export function describeRename(from: string, to: string): string {
  return t().activity.rename(from, to);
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
  for (const [ticker, h] of now) {
    const prev = old.get(ticker);
    if (!prev) added++;
    else if (!sameLot(prev, h)) changed++;
  }
  return { added, soldOut: [...old.keys()].filter(ticker => !now.has(ticker)).length, changed };
}

function describeDiff({ added, soldOut, changed }: AccountDiff): string {
  const words = t().activity;
  const parts = [
    added && words.added(added),
    soldOut && words.soldOut(soldOut),
    changed && words.changed(changed),
  ].filter(Boolean);
  return parts.length ? parts.join(words.listSeparator) : words.noChanges;
}

export function describeImport(imports: { account: string; diff: AccountDiff }[]): string {
  const words = t().activity;
  if (imports.length === 1) return words.importOne(imports[0].account, describeDiff(imports[0].diff));
  return words.importMany(imports.map(i => ({ account: i.account, what: describeDiff(i.diff) })));
}
