import { describeAddition, describeEdit, type ActivityEntry } from './activity';
import { CASH_TICKERS, upsertHolding } from './trade';
import { TICKER, toNumber } from './typedTrades';
import { isDemoHolding } from '../data/seed';
import type { Holding } from '../types';

export const SCREENSHOT_ACK_KEY = 'pg:screenshot-ack';

export const hasScreenshotConsent = (storage: Pick<Storage, 'getItem'> = localStorage) => storage.getItem(SCREENSHOT_ACK_KEY) === '1';
export const giveScreenshotConsent = (storage: Pick<Storage, 'setItem'> = localStorage) => storage.setItem(SCREENSHOT_ACK_KEY, '1');

export const DEFAULT_SCREENSHOT_ACCOUNT = 'Robinhood';

/** The account to save into: a typed name that differs only in case is the existing account. */
export function screenshotAccount(name: string, accounts: string[]): string {
  const clean = name.trim();
  return accounts.find(a => a.toLowerCase() === clean.toLowerCase()) ?? clean;
}

/** What to tell someone about the name typed under "New account", if anything. */
export function newAccountNote(name: string, accounts: string[]): string | null {
  const account = screenshotAccount(name, accounts);
  if (!account) return 'Enter a name for the account.';
  return accounts.includes(account) ? `You already have ${account}. These rows will update it.` : null;
}

/** A review row. Numbers stay as text so they can be edited. */
export interface ScreenshotDraft {
  id: number;
  ticker: string;
  shares: string;
  /** Empty when the picture shows no cost. */
  cost: string;
  /** Market value per share, used only as the first price of a new holding. */
  price?: number;
}

export interface ScreenshotHolding {
  ticker: string;
  shares: number;
  cost?: number;
  price?: number;
}

export type RowStatus = 'new' | 'changed' | 'unchanged';

type ReadRow = { ticker: string; shares: number; costPerShare?: number; marketValue?: number };

export function toDrafts(read: ReadRow[]): { rows: ScreenshotDraft[]; skippedCash: number } {
  const all = read.map(r => ({ ...r, ticker: r.ticker.replace(/\*/g, '').trim().toUpperCase() }));
  const holdings = all.filter(r => !CASH_TICKERS.includes(r.ticker));
  return {
    rows: holdings.map((r, id) => ({
      id,
      ticker: r.ticker,
      shares: String(r.shares),
      cost: r.costPerShare && r.costPerShare > 0 ? String(r.costPerShare) : '',
      price: r.marketValue && r.shares > 0 ? r.marketValue / r.shares : undefined,
    })),
    skippedCash: all.length - holdings.length,
  };
}

export function toHolding({ ticker, shares, cost, price }: ScreenshotDraft): ScreenshotHolding {
  return { ticker: ticker.trim().toUpperCase(), shares: toNumber(shares), cost: cost.trim() ? toNumber(cost) : undefined, price };
}

const positive = (n: number) => n > 0 && Number.isFinite(n);

/** A message per invalid row, else null. */
export function checkDrafts(rows: ScreenshotDraft[]): (string | null)[] {
  const tickers = rows.map(r => toHolding(r).ticker);
  return rows.map(row => {
    const { ticker, shares, cost } = toHolding(row);
    if (!new RegExp(`^${TICKER}$`, 'i').test(ticker)) return 'Enter a ticker.';
    if (CASH_TICKERS.includes(ticker)) return 'Cash is not imported. Remove this row.';
    if (tickers.indexOf(ticker) !== tickers.lastIndexOf(ticker)) return `${ticker} is listed twice. Keep one row with the total.`;
    if (!positive(shares)) return 'Enter how many shares.';
    if (cost !== undefined && !positive(cost)) return 'Enter a cost above zero, or leave it empty.';
    return null;
  });
}

export const findHeld = (holdings: Holding[], account: string, ticker: string) =>
  holdings.find(h => h.account === account && h.ticker.toUpperCase() === ticker);

const cents = (n: number) => Math.round(n * 100);

export function rowStatus(holdings: Holding[], account: string, { ticker, shares, cost }: ScreenshotHolding): RowStatus {
  const held = findHeld(holdings, account, ticker);
  if (!held) return 'new';
  // Pictures show cost to the cent; a stored average may be finer.
  const sameCost = cost === undefined || (held.costBasis !== undefined && cents(held.costBasis) === cents(cost));
  return held.shares === shares && sameCost ? 'unchanged' : 'changed';
}

const changedRows = (holdings: Holding[], account: string, rows: ScreenshotHolding[]) =>
  rows.filter(r => rowStatus(holdings, account, r) !== 'unchanged');

/** Sets shares (and cost when shown). Holdings not in the rows are left alone. */
export function applyScreenshot(holdings: Holding[], account: string, rows: ScreenshotHolding[], newId: () => string): Holding[] {
  const changed = changedRows(holdings, account, rows);
  if (changed.length === 0) return holdings;
  return changed.reduce((hs, { ticker, shares, cost, price }) => upsertHolding(hs, ticker, account, {
    shares,
    ...(cost !== undefined && { costBasis: cost }),
    ...(!findHeld(hs, account, ticker) && { lastPrice: price }),
  }, newId()), holdings);
}

/** One log line per change, none for demo holdings. Each has its own `at`, so it can be redated alone. */
export function screenshotEntries(holdings: Holding[], account: string, rows: ScreenshotHolding[], at: number): ActivityEntry[] {
  return changedRows(holdings, account, rows)
    .filter(r => { const held = findHeld(holdings, account, r.ticker); return !held || !isDemoHolding(held); })
    .map((r, i) => ({
      at: at + i,
      text: (findHeld(holdings, account, r.ticker) ? describeEdit : describeAddition)(r.ticker, account, r.shares),
    }));
}
