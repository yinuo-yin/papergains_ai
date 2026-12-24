import { resolveAlias, type AccountAliases } from './accountNames';
import { isTradeDate } from './activity';
import { localISODate } from './earnings';
import { applyTrades, type Trade } from './trade';
import type { Holding } from '../types';
import { locale, t } from '../i18n';

/** A review row. Numbers stay as text so they can be edited. */
export interface TradeDraft {
  id: number;
  side: 'buy' | 'sell';
  ticker: string;
  shares: string;
  price: string;
  /** Empty until picked. */
  account: string;
  date: string;
}

interface Context {
  accounts: string[];
  aliases: AccountAliases;
  /** The account page you are on, or 'all'. */
  selectedAccount: string;
  today?: string;
}

const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+`;
export const TICKER = String.raw`[a-z]{1,5}(?:[.-][a-z])?`;
const LINE = new RegExp(
  String.raw`^(bought|buy|sold|sell) (${NUM}) (?:shares? (?:of )?)?(${TICKER})(?:(?: at | ?@ ?)\$?(${NUM}))?(?: (?:in )?(.+))?$`,
  'i',
);
// Simple forms only: 买入 or 卖出, shares, ticker and an optional price. No account or date.
const ZH_LINE = new RegExp(
  String.raw`^(买入|买了|买|卖出|卖了|卖) ?(${NUM}) ?股? ?(${TICKER})(?: ?(?:价格|单价|每股|以|@)? ?:? ?\$?(${NUM}) ?(?:美元|美金|刀)?)?$`,
  'i',
);
// The date must end there, or "on 12/20th" would glue "th" onto the ticker.
const ON_DATE = / on (\d[\d/-]*)(?!\S)/i;

export const toNumber = (s: string) => Number(s.replace(/,/g, ''));

/** The one account the typed words mean, or null. */
function matchAccount(typed: string, { accounts, aliases }: Context): string | null {
  const want = typed.toLowerCase();
  const named = accounts.find(a => a.toLowerCase() === want);
  if (named) return named;
  const old = Object.keys(aliases).find(a => a.toLowerCase() === want);
  const renamed = old && resolveAlias(old, aliases, accounts);
  if (renamed && accounts.includes(renamed)) return renamed;
  const withWord = accounts.filter(a => a.toLowerCase().split(/\s+/).includes(want));
  return withWord.length === 1 ? withWord[0] : null;
}

/** M/D, M/D/YY, M/D/YYYY or YYYY-MM-DD. Without a year, the latest such day up to today. */
function parseDay(typed: string, today: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  const us = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(typed);
  if (!iso && !us) return null;
  const [month, day] = (iso ? [iso[2], iso[3]] : [us![1], us![2]]).map(Number);
  const year = iso ? iso[1] : us![3];
  const thisYear = Number(today.slice(0, 4));
  // Eight years back covers 2/29.
  const years = year ? [Number(year.length === 2 ? `20${year}` : year)] : Array.from({ length: 9 }, (_, i) => thisYear - i);
  for (const y of years) {
    const d = new Date(y, month - 1, day);
    const date = localISODate(d);
    if (d.getMonth() === month - 1 && d.getDate() === day && isTradeDate(date, today)) return date;
  }
  return null;
}

function parseLine(line: string, id: number, context: Context): TradeDraft | null {
  const { accounts, selectedAccount, today = localISODate() } = context;
  // NFKC turns the full-width digits and punctuation of a Chinese keyboard into plain ones.
  let rest = line.normalize('NFKC').replace(/\s+/g, ' ').replace(/[.。]$/, '');
  const on = ON_DATE.exec(rest);
  const date = on ? parseDay(on[1], today) : today;
  if (on) rest = rest.replace(ON_DATE, '');
  const match = LINE.exec(rest) ?? ZH_LINE.exec(rest);
  if (!match || !date) return null;
  const [, verb, shares, ticker, price = '', typedAccount] = match;
  const fallback = accounts.includes(selectedAccount) ? selectedAccount : accounts.length === 1 ? accounts[0] : '';
  const account = typedAccount ? matchAccount(typedAccount, context) : fallback;
  if (account === null || toNumber(shares) <= 0) return null;
  return {
    id,
    side: /^[b买]/i.test(verb) ? 'buy' : 'sell',
    ticker: ticker.toUpperCase(),
    shares,
    price,
    account,
    date,
  };
}

/** One trade per line. Lines that cannot be read come back as typed. */
export function parseTrades(text: string, context: Context): { rows: TradeDraft[]; unread: string[] } {
  const rows: TradeDraft[] = [];
  const unread: string[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const row = parseLine(line, i, context);
    if (row) rows.push(row);
    else unread.push(line);
  });
  return { rows, unread };
}

export function toTrade({ side, ticker, shares, price, account, date }: TradeDraft): Trade {
  const delta = toNumber(shares);
  return { ticker: ticker.trim().toUpperCase(), account, deltaShares: side === 'buy' ? delta : -delta, price: toNumber(price), date };
}

function checkRow(row: TradeDraft, holdings: Holding[], today: string): string | null {
  const { ticker, account, deltaShares, price } = toTrade(row);
  if (!new RegExp(`^${TICKER}$`, 'i').test(ticker)) return t().errors.enterTicker;
  if (!(Math.abs(deltaShares) > 0 && Number.isFinite(deltaShares))) return t().errors.enterShares;
  if (row.price.trim() && !(price > 0 && Number.isFinite(price))) return t().errors.priceAboveZero;
  if (!account) return t().errors.pickAccount;
  if (!isTradeDate(row.date, today)) return t().errors.pickTradeDate;
  const held = holdings.find(h => h.ticker.toUpperCase() === ticker && h.account === account)?.shares ?? 0;
  if (-deltaShares > held) {
    return held === 0 ? t().errors.notHeld(ticker, account) : t().errors.onlyHold(held, held.toLocaleString(locale()), ticker, account);
  }
  return null;
}

/** A message per invalid row, else null. Each row counts the valid rows above it. */
export function checkTrades(rows: TradeDraft[], holdings: Holding[], today = localISODate()): (string | null)[] {
  let held = holdings;
  return rows.map(row => {
    const error = checkRow(row, held, today);
    if (!error) held = applyTrades(held, [toTrade(row)], () => `check-${row.id}`);
    return error;
  });
}
