import { resolveAlias, type AccountAliases } from './accountNames';
import { isTradeDate } from './activity';
import { readAmount } from './number';
import { localISODate } from './earnings';
import { applyTrades, cashTooSmall, needsPrice, roundShares, type Trade } from './trade';
import type { Holding } from '../types';
import { locale, t } from '../i18n';

/** A review row. Numbers stay as text so they can be edited. */
export interface TradeDraft {
  id: number;
  side: 'buy' | 'sell';
  ticker: string;
  shares: string;
  price: string;
  /** `price` may be per share or the total: the user has to say which. */
  askPrice?: boolean;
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
// A dollar amount. Groups: the words before it, "total", the number, the words after it.
const AMOUNT = String.raw`(?:( at | for | ?@ ?| )(total (?:of )?)?\$?(${NUM})(?!\S)(?: dollars)?(?: (each|per share|in total|total))?)?`;
// "10 [shares of] AAPL" or "AAPL[,] 10 [shares]". Groups: shares, ticker, or ticker, shares.
const WHAT = String.raw`(?:(${NUM}) (?:shares? (?:of )?)?(${TICKER})|(${TICKER})(?:, ?| )(${NUM})(?: shares?)?)`;
const LINE = new RegExp(
  String.raw`^(bought|buy|sold|sell) ${WHAT}${AMOUNT}(?: (?:in )?(.+))?$`,
  'i',
);
// Simple forms only: 买入 or 卖出, shares, ticker and an optional amount. No account or date.
const ZH_LINE = new RegExp(
  String.raw`^(买入|买了|买|卖出|卖了|卖) ?(${NUM}) ?股? ?(${TICKER})(?:[ ,]*((?:以 ?)?(?:价格|单价|每股|@|at|total|总共|总计|总价|合计|一共|共)?) ?:? ?\$?(${NUM}) ?(?:美元|美金|刀)? ?(每股|一股|总共|总计|total)?)?$`,
  'i',
);
// The words around an amount that say what it is. Total is checked first: 总价 also holds 价.
const TOTAL = /total|总|合计|共/i;
const PER_SHARE = /at|@|each|per share|价|每股|一股|以/i;
// Words that can only mean per share, so beside a total they contradict it (价 and 以 also appear in 总价 and 以总价).
const PER_SHARE_ONLY = /\bat\b|@|each|per share|单价|每股|一股/i;

// The date must end there, or "on 12/20th" would glue "th" onto the ticker.
const ON_DATE = / on (\d[\d/-]*)(?!\S)/i;

export const isTicker = (s: string) => new RegExp(`^${TICKER}$`, 'i').test(s);

/** A review box's number: 0 when empty, NaN when it cannot be read. */
export const toNumber = (s: string) => (s.trim() ? readAmount(s) : 0);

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

/** Settles what the typed amount was; a total becomes the price per share. */
export function pickAmount(row: TradeDraft, as: 'share' | 'total'): TradeDraft {
  const each = Math.round((toNumber(row.price) / toNumber(row.shares)) * 10000) / 10000;
  // An amount that cannot be read stays as typed, to be corrected.
  const price = as === 'total' && Number.isFinite(each) ? String(each) : row.price;
  return { ...row, price, askPrice: false };
}

function parseLine(line: string, id: number, context: Context): TradeDraft | null {
  const { accounts, selectedAccount, today = localISODate() } = context;
  // NFKC turns the full-width digits and punctuation of a Chinese keyboard into plain ones.
  let rest = line.normalize('NFKC').replace(/\s+/g, ' ').replace(/[.。]$/, '');
  const on = ON_DATE.exec(rest);
  const date = on ? parseDay(on[1], today) : today;
  if (on) rest = rest.replace(ON_DATE, '');
  const en = LINE.exec(rest);
  const match = en ?? ZH_LINE.exec(rest);
  if (!match || !date) return null;
  const [verb, shares, ticker] = en ? [en[1], en[2] ?? en[5], en[3] ?? en[4]] : match.slice(1);
  const [before = '', amount = '', after = '', typedAccount] = en
    ? [`${en[6] ?? ''}${en[7] ?? ''}`, en[8], en[9], en[10]]
    : [match[4], match[5], match[6]];
  const fallback = accounts.includes(selectedAccount) ? selectedAccount : accounts.length === 1 ? accounts[0] : '';
  const account = typedAccount ? matchAccount(typedAccount, context) : fallback;
  if (account === null || toNumber(shares) <= 0) return null;
  const words = `${before} ${after}`;
  const row: TradeDraft = {
    id,
    side: /^[b买]/i.test(verb) ? 'buy' : 'sell',
    ticker: ticker.toUpperCase(),
    shares,
    price: amount,
    askPrice: amount !== '',
    account,
    date,
  };
  if (TOTAL.test(words)) return PER_SHARE_ONLY.test(words) ? row : pickAmount(row, 'total');
  return PER_SHARE.test(words) ? pickAmount(row, 'share') : row;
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
  if (!isTicker(ticker)) return t().errors.enterTicker;
  if (!(toNumber(row.shares) > 0 && Number.isFinite(deltaShares))) return t().errors.enterShares;
  if (row.price.trim() && !(price > 0 && Number.isFinite(price))) return t().errors.priceAboveZero;
  if (row.askPrice && row.price.trim()) return t().errors.pickAmount;
  if (!account) return t().errors.pickAccount;
  if (!isTradeDate(row.date, today)) return t().errors.pickTradeDate;
  if (deltaShares > 0 && !price && needsPrice(holdings, ticker)) return t().errors.needPrice(ticker);
  const held = roundShares(holdings.find(h => h.ticker.toUpperCase() === ticker && h.account === account)?.shares ?? 0);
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

/** Per row: a buy that its account's cash, after the rows above, cannot pay for. */
export function unpaidRows(rows: TradeDraft[], holdings: Holding[]): boolean[] {
  let held = holdings;
  return rows.map(row => {
    const { ticker, account, deltaShares, price } = toTrade(row);
    const unpaid = cashTooSmall(held, ticker, account, deltaShares, price);
    held = applyTrades(held, [toTrade(row)], () => `cash-${row.id}`);
    return unpaid;
  });
}
