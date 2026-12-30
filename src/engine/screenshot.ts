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
  /** A per-share figure was read that could be the cost but could not be told apart from the price. */
  unplaced?: boolean;
}

export interface ScreenshotHolding {
  ticker: string;
  shares: number;
  cost?: number;
  price?: number;
  unplaced?: boolean;
}

export type RowStatus = 'new' | 'changed' | 'unchanged';

export type CashKind = 'core' | 'settled' | 'available' | 'buying-power';
export type ReadRow = { ticker: string; shares: number; costPerShare?: number; perShare?: number; marketValue?: number; cashKind?: CashKind };
export interface CashLine { kind: CashKind; amount: number; used: boolean }

/** Most trustworthy first: "available" can include unsettled money, and buying power can include margin. */
const CASH_KINDS: CashKind[] = ['core', 'settled', 'available', 'buying-power'];

/** True when shares at this figure make the row's value, within rounding, so it is the price. */
const isPrice = (perShare: number, shares: number, value: number) =>
  // Some phone views round the value to whole dollars.
  Math.abs(perShare * shares - value) <= shares * 0.005 + (Number.isInteger(value) ? 0.5 : 0) + 0.01 + 1e-9;

/** A labelled cost wins; an unlabelled figure is the cost when it cannot be the price. */
function readCost({ shares, costPerShare, perShare, marketValue }: ReadRow): number | undefined {
  if (costPerShare && costPerShare > 0) return costPerShare;
  return perShare && perShare > 0 && marketValue && !isPrice(perShare, shares, marketValue) ? perShare : undefined;
}

/**
 * Cash lines are not holdings. Only the lines of the most trustworthy kind read are added up, to the cent,
 * and can replace the account's cash.
 */
export function toDrafts(read: ReadRow[]): { rows: ScreenshotDraft[]; cash: number | null; cashIsBuyingPower: boolean; cashLines: CashLine[] } {
  const all = read.map(r => ({ ...r, ticker: r.ticker.replace(/\*/g, '').trim().toUpperCase() }));
  const found = all.filter(r => CASH_TICKERS.includes(r.ticker) && r.shares >= 0)
    // A money market ticker is the core position even when the kind is left out.
    .map(r => ({ kind: r.cashKind ?? (r.ticker === 'CASH' ? 'settled' : 'core'), amount: r.shares }));
  const used = CASH_KINDS.find(kind => found.some(l => l.kind === kind));
  // The same line listed twice on a picture counts once.
  const cashLines = found.map((l, i) => ({ ...l, used: l.kind === used && found.findIndex(o => o.kind === l.kind && o.amount === l.amount) === i }));
  const stocks = all.filter(r => !CASH_TICKERS.includes(r.ticker));
  // Where one row's unlabelled figure is clearly cost, a row whose figure matches the price may be cost too: flag it.
  const costColumn = stocks.some(r => !r.costPerShare && readCost(r) !== undefined);
  return {
    rows: stocks.map((r, id) => {
      const cost = readCost(r);
      return {
        id,
        ticker: r.ticker,
        shares: String(r.shares),
        cost: cost === undefined ? '' : String(cost),
        price: r.marketValue && r.shares > 0 ? r.marketValue / r.shares : undefined,
        ...(cost === undefined && r.perShare && (!r.marketValue || costColumn) && { unplaced: true }),
      };
    }),
    cash: used ? Math.round(cashLines.reduce((s, l) => (l.used ? s + l.amount : s), 0) * 100) / 100 : null,
    cashIsBuyingPower: used === 'buying-power',
    cashLines,
  };
}

export function toHolding({ ticker, shares, cost, price, unplaced }: ScreenshotDraft): ScreenshotHolding {
  return { ticker: ticker.trim().toUpperCase(), shares: toNumber(shares), cost: cost.trim() ? toNumber(cost) : undefined, price, ...(unplaced && { unplaced }) };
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

export type CostNote = { kind: 'none'; unplaced?: boolean } | { kind: 'kept'; cost: number; unplaced?: boolean } | { kind: 'change'; from: number; to: number };

/** What the review screen says about a row's cost, if anything. */
export function costNote(holdings: Holding[], account: string, { ticker, cost, unplaced }: ScreenshotHolding): CostNote | null {
  const held = findHeld(holdings, account, ticker)?.costBasis;
  if (cost === undefined) return { ...(held === undefined ? { kind: 'none' } : { kind: 'kept', cost: held }), ...(unplaced && { unplaced }) };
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
