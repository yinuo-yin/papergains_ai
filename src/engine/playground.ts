// The playground's sums: pretend trades, what they are worth, the same cash in VOO, and ticker spotting.
import type { Quote } from '../types';

export const BENCHMARK = 'VOO';
export const SOURCES = ['ideas', 'buddy', 'own'] as const;
export type Source = (typeof SOURCES)[number];
export type Side = 'buy' | 'sell';

/** Dates are New York dates of the price used, so only later splits apply. */
export interface PlaygroundTrade { at: number; date: string; ticker: string; shares: number; price: number; source: Source }
/** Only the start and the trades are saved; everything else is computed. */
export interface Playground { at: number; date: string; cash: number; voo: number; trades: PlaygroundTrade[] }

export interface Split { date: string; ratio: number }
export interface Close { date: string; close: number }
export interface PriceCache {
  quotes: Record<string, Quote>;
  /** Closes are split-adjusted, so they are prices of today's shares. `day` is when they were fetched. */
  history: Record<string, { day: string; closes: Close[]; splits: Split[] }>;
}

const newYork = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const nyDate = (ms: number) => newYork.format(ms);

/** A last quote this old means the ticker has stopped trading: no market closes for a week. */
export const isStaleQuote = (asOf: number, now: number) => now - asOf > 7 * 86_400_000;

/** How many shares one share held on `after` has become since. */
export const splitFactor = (splits: Split[], after: string) =>
  splits.reduce((f, s) => (s.date > after ? f * s.ratio : f), 1);

const factor = (cache: PriceCache, ticker: string, after: string) => splitFactor(cache.history[ticker]?.splits ?? [], after);
const todaysShares = (t: PlaygroundTrade, cache: PriceCache) => t.shares * factor(cache, t.ticker, t.date);
const cashAfter = (start: number, trades: PlaygroundTrade[]) => trades.reduce((c, t) => c - t.shares * t.price, start);

export const addTrade = (pg: Playground, trade: Omit<PlaygroundTrade, 'at'>): Playground =>
  ({ ...pg, trades: [...pg.trades, { ...trade, at: Date.now() }] });

/** The latest price of one of today's shares: the quote unless a later close is known, else what was last paid. */
export function latestPrice(pg: Playground, cache: PriceCache, ticker: string): { price: number; date: string } {
  const quote = cache.quotes[ticker];
  const close = cache.history[ticker]?.closes.at(-1);
  // A quote left over from an earlier visit (today's fetch failed) must not beat a newer close.
  if (quote) {
    const date = nyDate(quote.asOf);
    if (!close || date >= close.date) return { price: quote.price / factor(cache, ticker, date), date };
  }
  if (close) return { price: close.close, date: close.date };
  const trade = pg.trades.filter(t => t.ticker === ticker).at(-1);
  if (trade) return { price: trade.price / factor(cache, ticker, trade.date), date: trade.date };
  return { price: pg.voo / factor(cache, ticker, pg.date), date: pg.date };
}

/** One per ticker and source. `shares` are today's; `gain` includes what was already sold. */
export interface Line { ticker: string; source: Source; shares: number; price: number; date: string; value: number; gain: number }

function allLines(pg: Playground, cache: PriceCache): Line[] {
  const groups = new Map<string, PlaygroundTrade[]>();
  for (const t of pg.trades) {
    const key = `${t.ticker}|${t.source}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.values()].map(trades => {
    const { ticker, source } = trades[0];
    const sum = trades.reduce((s, t) => s + todaysShares(t, cache), 0);
    const shares = Math.abs(sum) < 1e-6 ? 0 : sum;
    const { price, date } = latestPrice(pg, cache, ticker);
    const value = shares * price;
    return { ticker, source, shares, price, date, value, gain: value + cashAfter(0, trades) };
  });
}

export function summarize(pg: Playground, cache: PriceCache) {
  const all = allLines(pg, cache);
  const cash = cashAfter(pg.cash, pg.trades);
  const value = cash + all.reduce((s, l) => s + l.value, 0);
  const bySource = SOURCES.filter(source => all.some(l => l.source === source))
    .map(source => ({ source, gain: all.reduce((s, l) => (l.source === source ? s + l.gain : s), 0) }));
  return { lines: all.filter(l => l.shares > 0), cash: Math.max(0, cash), value, gain: value - pg.cash, bySource };
}

export interface Point { date: string; playground: number; voo: number }

/** One point per market day since the start, from daily closes; the latest day uses the latest quotes. */
export function series(pg: Playground, cache: PriceCache): Point[] {
  const vooShares = (pg.cash / pg.voo) * factor(cache, BENCHMARK, pg.date);
  const latest = cache.quotes[BENCHMARK] && latestPrice(pg, cache, BENCHMARK);
  const closeOn = (ticker: string, date: string) => cache.history[ticker]?.closes.findLast(c => c.date <= date)?.close;

  const points = (cache.history[BENCHMARK]?.closes ?? [])
    .filter(c => c.date >= pg.date && (!latest || c.date < latest.date))
    .map(({ date, close }) => {
      const trades = pg.trades.filter(t => t.date <= date);
      const held = trades.reduce((sum, t) => {
        const price = closeOn(t.ticker, date) ?? t.price / factor(cache, t.ticker, t.date);
        return sum + todaysShares(t, cache) * price;
      }, 0);
      return { date, playground: cashAfter(pg.cash, trades) + held, voo: vooShares * close };
    });
  if (latest) points.push({ date: latest.date, playground: summarize(pg, cache).value, voo: vooShares * latest.price });
  return points;
}

/**
 * A pretend trade's share change, or why it is refused. `held` is what the line holds, counted as of
 * the price's date. Amounts within a cent count as all of the cash or all of the shares.
 */
export function tradeShares({ side, unit, amount, price, held, cash }: {
  side: Side; unit: 'usd' | 'shares'; amount: number; price: number; held: number; cash: number;
}): { shares: number } | { error: 'amount' | 'cash' | 'shares' } {
  if (!(amount > 0) || !(price > 0) || !Number.isFinite(amount)) return { error: 'amount' };
  const shares = unit === 'usd' ? amount / price : amount;
  if (side === 'buy') return shares * price > cash + 0.005 ? { error: 'cash' } : { shares };
  if (held > 0 && Math.abs(shares - held) * price < 0.01) return { shares: -held };
  return shares > held ? { error: 'shares' } : { shares: -shares };
}

/** Tickers that read as ordinary words, so they count only as (T) or $T, like all one and two letter ones. */
const WORDS = new Set(['NOW', 'LOW', 'ICE', 'SO', 'ALL', 'ARE', 'CAT', 'KEY', 'COST', 'FAST', 'TECH', 'WELL', 'DAY', 'BIG', 'NEW', 'ONE', 'OUT', 'ANY', 'CAN', 'HAS', 'FOR', 'APP', 'PEG', 'PSA']);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The known tickers a text names, in the order it names them, five at most. */
export function spotTickers(text: string, known: Iterable<string>): string[] {
  const found: { ticker: string; at: number }[] = [];
  for (const ticker of new Set([...known].map(k => k.toUpperCase()))) {
    // Class shares are written BRK.B or BRK-B.
    const name = escape(ticker).replace('\\.', '[.-]');
    const marked = `\\$${name}(?![A-Za-z0-9])|[(（]\\s*${name}\\s*[)）]`;
    const bare = ticker.length <= 2 || WORDS.has(ticker) ? '' : `|(?<![A-Za-z0-9.$-])${name}(?![A-Za-z0-9]|[.-][A-Za-z0-9])`;
    const match = new RegExp(marked + bare).exec(text);
    if (match) found.push({ ticker, at: match.index });
  }
  return found.sort((a, b) => a.at - b.at).slice(0, 5).map(f => f.ticker);
}
