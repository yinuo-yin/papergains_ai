// How past ideas did: the log of names shown, and each one's price change next to VOO's.
import type { Idea } from '../../api/_ideas';
import { BENCHMARK, type Close } from './playground';

/** The idea list has about 170 names, so today nothing drops. */
export const MAX_LOG = 200;

/** Public facts only: no AI text, account or amount. `date` is the New York date the name was first shown. */
export type LogEntry = Pick<Idea, 'ticker' | 'name' | 'sector' | 'kind'> & { date: string };

/** `date` is when the name was shown, `asOf` the date of the "now" prices. */
export interface PriceRow { date: string; then: number; now: number; vooThen: number; vooNow: number; asOf: string }

/** Adds names, each keeping its earliest date, oldest first. The same list comes back if nothing changed. */
export function addToLog(log: LogEntry[], ideas: Omit<LogEntry, 'date'>[], date: string): LogEntry[] {
  const byTicker = new Map(log.map(e => [e.ticker, e]));
  let changed = false;
  for (const { ticker, name, sector, kind } of ideas) {
    const old = byTicker.get(ticker);
    if (old && old.date <= date) continue;
    byTicker.set(ticker, { ticker, name, sector, kind, date });
    changed = true;
  }
  return changed ? [...byTicker.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_LOG) : log;
}

/** Two copies of the log as one. `base` comes back as it is if `more` adds nothing to it. */
export const mergeLogs = (base: LogEntry[], more: LogEntry[]) =>
  more.reduce((log, e) => addToLog(log, [e], e.date), base);

/** Both ends come from one download of split-adjusted closes, so a split cannot look like a loss. */
export function priceRow(date: string, closes: Close[], voo: Close[]): PriceRow | null {
  const on = (list: Close[], day: string) => list.findLast(c => c.date <= day);
  const then = on(closes, date);
  const now = closes.at(-1);
  const vooThen = on(voo, date);
  const vooNow = now && on(voo, now.date);
  return then && now && vooThen && vooNow
    ? { date, then: then.close, now: now.close, vooThen: vooThen.close, vooNow: vooNow.close, asOf: now.date }
    : null;
}

const oneDecimal = (v: number) => Math.round(v * 10) / 10;

/** Changes in percent; `diff` is in points, rounded as shown. */
export function compare(row: PriceRow) {
  const change = (row.now / row.then - 1) * 100;
  const voo = (row.vooNow / row.vooThen - 1) * 100;
  return { early: row.asOf <= row.date, change, voo, diff: oneDecimal(change - voo) };
}

/** VOO itself, names without a price and names too new to judge are not counted. `missing` counts those without a price. */
export function summarizeRecord<R extends PriceRow>(log: LogEntry[], prices: Record<string, R>) {
  const rows = log.map(entry => {
    const saved = prices[entry.ticker];
    // A row for another date is out of date: an earlier showing arrived from another device.
    return { entry, row: saved?.date === entry.date ? saved : null };
  });
  const others = rows.filter(r => r.entry.ticker !== BENCHMARK);
  const diffs = others.flatMap(({ row }) => {
    const result = row && compare(row);
    return result && !result.early ? [result.diff] : [];
  });
  return {
    rows,
    counted: diffs.length,
    beat: diffs.filter(d => d > 0).length,
    average: diffs.length ? oneDecimal(diffs.reduce((s, d) => s + d, 0) / diffs.length) : 0,
    missing: others.filter(r => !r.row).length,
  };
}
