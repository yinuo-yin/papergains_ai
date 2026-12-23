import type { TickerEarnings } from '../types';
import { daysBetween, localISODate } from './earnings';
import { LIMITS, type Health } from './health';
import { earningsVerdict } from './verdict';
import { IDEAS_CASH_POINT } from './ideas';

// The few points worth seeing first, picked from the health check and cached earnings.

export interface Point {
  id: string;
  text: string;
  ticker?: string; // opens that company's snapshot
  ideas?: boolean; // opens Ideas; with neither, the health check
}

export const MAX_POINTS = 4;
export const RECENT_DAYS = 30;

const pct = (v: number) => `${v.toFixed(1)}%`;

/** Held tickers whose report is recent and already in the cached history, newest first. */
function recentResults(entries: Record<string, TickerEarnings>, today: string) {
  return Object.values(entries)
    .flatMap(({ ticker, last, history, historyFetchedAt }) => {
      if (!last || last.epsActual == null || historyFetchedAt == null) return [];
      const age = daysBetween(today, last.date);
      // History fetched by the report day may still end at the quarter before.
      if (age < -RECENT_DAYS || localISODate(new Date(historyFetchedAt)) <= last.date) return [];
      const verdict = earningsVerdict(history);
      if (!verdict || history.at(-1)!.actual == null) return [];
      return [{ date: last.date, notable: !!verdict.notable, point: { id: `earnings-${ticker}`, ticker, text: `${ticker} latest earnings: ${verdict.short}${verdict.notable ? ', worth a look' : ''}` } }];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function standoutPoints({ largest, topFive, sector, overlaps }: Health, entries: Record<string, TickerEarnings>, today: string, cashPct = 0): Point[] {
  const results = recentResults(entries, today);
  const [overlap] = overlaps;
  return [
    cashPct >= IDEAS_CASH_POINT && { id: 'cash', ideas: true, text: `You have ${pct(cashPct)} in cash` },
    largest?.flagged && { id: 'company', text: `${largest.name} is ${pct(largest.pct)} of your portfolio (flagged at ${LIMITS.company}%)` },
    ...(sector?.over ?? []).map(s => ({ id: `sector-${s.name}`, text: `${s.name} is ${pct(s.pct)} of your portfolio (flagged at ${LIMITS.sector}% for one sector)` })),
    topFive?.flagged && { id: 'top-five', text: `Your ${topFive.count === 1 ? 'only company is' : `${topFive.count} largest companies are`} ${pct(topFive.pct)} together (flagged at ${LIMITS.topFive}%)` },
    ...results.filter(r => r.notable).map(r => r.point),
    overlap && {
      id: 'overlap',
      text: `${overlap.ticker} is in ${overlap.accounts.length} accounts, ${pct(overlap.pct)} combined${overlaps.length > 1 ? ` (and ${overlaps.length - 1} more held twice or more)` : ''}`,
    },
    ...results.filter(r => !r.notable).map(r => r.point),
  ].filter(p => !!p).slice(0, MAX_POINTS);
}
