import { describeAddition, describeEdit, type ActivityEntry } from './activity';
import { CASH_TICKERS, upsertHolding } from './trade';
import { cashIn, setCash } from './cash';
import { TICKER, toNumber } from './typedTrades';
import { isDemoHolding } from '../data/seed';
import type { Holding } from '../types';
import { t, usd } from '../i18n';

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
  if (!account) return t().errors.accountNameNeeded;
  return accounts.includes(account) ? t().screenshot.alreadyHave(account) : null;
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

type ReadRow = { ticker: string; shares: number; costPerShare?: number; marketValue?: number; buyingPower?: boolean };

/**
 * Cash lines are not holdings; their sum, to the cent, can replace the account's cash. Buying power can
 * include margin, so it counts only when there is no other cash line, and is flagged.
 */
export function toDrafts(read: ReadRow[]): { rows: ScreenshotDraft[]; cash: number | null; cashIsBuyingPower: boolean } {
  const all = read.map(r => ({ ...r, ticker: r.ticker.replace(/\*/g, '').trim().toUpperCase() }));
  const cashRows = all.filter(r => CASH_TICKERS.includes(r.ticker) && r.shares >= 0);
  const settled = cashRows.filter(r => !r.buyingPower);
  const counted = settled.length ? settled : cashRows;
  return {
    rows: all.filter(r => !CASH_TICKERS.includes(r.ticker)).map((r, id) => ({
      id,
      ticker: r.ticker,
      shares: String(r.shares),
      cost: r.costPerShare && r.costPerShare > 0 ? String(r.costPerShare) : '',
      price: r.marketValue && r.shares > 0 ? r.marketValue / r.shares : undefined,
    })),
    cash: counted.length ? Math.round(counted.reduce((s, r) => s + r.shares, 0) * 100) / 100 : null,
    cashIsBuyingPower: cashRows.length > 0 && settled.length === 0,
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
    if (!new RegExp(`^${TICKER}$`, 'i').test(ticker)) return t().errors.enterTicker;
    if (CASH_TICKERS.includes(ticker)) return t().errors.cashNotImported;
    if (tickers.indexOf(ticker) !== tickers.lastIndexOf(ticker)) return t().errors.listedTwice(ticker);
    if (!positive(shares)) return t().errors.enterShares;
    if (cost !== undefined && !positive(cost)) return t().errors.costAboveZero;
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

export type CostNote = { kind: 'none' } | { kind: 'kept'; cost: number } | { kind: 'change'; from: number; to: number };

/** What the review screen says about a row's cost, if anything. */
export function costNote(holdings: Holding[], account: string, { ticker, cost }: ScreenshotHolding): CostNote | null {
  const held = findHeld(holdings, account, ticker)?.costBasis;
  if (cost === undefined) return held === undefined ? { kind: 'none' } : { kind: 'kept', cost: held };
  return held === undefined || cents(held) === cents(cost) ? null : { kind: 'change', from: held, to: cost };
}

const changedRows = (holdings: Holding[], account: string, rows: ScreenshotHolding[]) =>
  rows.filter(r => rowStatus(holdings, account, r) !== 'unchanged');

export const changesCash = (holdings: Holding[], account: string, cash: number | undefined): cash is number =>
  cash !== undefined && cents(cash) !== cents(cashIn(holdings, account));

/** Sets shares (and cost when shown), and the account's cash when given. Holdings not in the rows are left alone. */
export function applyScreenshot(holdings: Holding[], account: string, rows: ScreenshotHolding[], newId: () => string, cash?: number): Holding[] {
  const updated = changedRows(holdings, account, rows).reduce((hs, { ticker, shares, cost, price }) => upsertHolding(hs, ticker, account, {
    shares,
    ...(cost !== undefined && { costBasis: cost }),
    ...(!findHeld(hs, account, ticker) && { lastPrice: price }),
  }, newId()), holdings);
  return changesCash(holdings, account, cash) ? setCash(updated, account, cash, newId()) : updated;
}

/** One log line per change, none for demo holdings. Each has its own `at`, so it can be redated alone. */
export function screenshotEntries(holdings: Holding[], account: string, rows: ScreenshotHolding[], at: number, cash?: number): ActivityEntry[] {
  const texts = changedRows(holdings, account, rows)
    .filter(r => { const held = findHeld(holdings, account, r.ticker); return !held || !isDemoHolding(held); })
    .map(r => (findHeld(holdings, account, r.ticker) ? describeEdit : describeAddition)(r.ticker, account, r.shares));
  if (changesCash(holdings, account, cash)) texts.push(t().activity.cash(account, usd(cashIn(holdings, account)), usd(cash)));
  return texts.map((text, i) => ({ at: at + i, text }));
}
