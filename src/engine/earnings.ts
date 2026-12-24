import type { AnalystTrend, EarningsEvent, EarningsHour, EpsQuarter, TickerEarnings } from '../types';
import { en, type Messages } from '../i18n/en';

// Pure functions for earnings data: parse Finnhub responses, compute derived numbers,
// and decide when cached data is stale. No network, no storage.

const DAY_MS = 86400000;

export const CALENDAR_MAX_AGE_HOURS = 20;
export const DETAIL_MAX_AGE_DAYS = 7;

// ── Dates ─────────────────────────────────────────────────────────────────────

/** Today's date as YYYY-MM-DD in the browser's local time zone (not UTC). */
export function localISODate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Whole calendar days from `today` to `date` (both YYYY-MM-DD). Negative if in the past. */
export function daysBetween(today: string, date: string): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

// ── Parsing ───────────────────────────────────────────────────────────────────

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function hour(v: unknown): EarningsHour {
  return v === 'bmo' || v === 'amc' || v === 'dmh' ? v : null;
}

interface RawCalendarEntry {
  date?: string; hour?: string; year?: number; quarter?: number; symbol?: string;
  epsEstimate?: number | null; epsActual?: number | null;
  revenueEstimate?: number | null; revenueActual?: number | null;
}

/**
 * Parse a Finnhub /calendar/earnings response for one ticker.
 * Returns the next report on or after `today` and the latest report before it.
 */
export function parseCalendar(
  json: unknown,
  ticker: string,
  today: string,
): { next: EarningsEvent | null; last: EarningsEvent | null } {
  const list = (json as { earningsCalendar?: RawCalendarEntry[] } | null)?.earningsCalendar;
  if (!Array.isArray(list)) return { next: null, last: null };

  const events: EarningsEvent[] = list
    .filter(e => e.symbol?.toUpperCase() === ticker.toUpperCase() && typeof e.date === 'string')
    .map(e => ({
      date:            e.date!,
      hour:            hour(e.hour),
      year:            num(e.year) ?? 0,
      quarter:         num(e.quarter) ?? 0,
      epsEstimate:     num(e.epsEstimate),
      epsActual:       num(e.epsActual),
      revenueEstimate: num(e.revenueEstimate),
      revenueActual:   num(e.revenueActual),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const next = events.find(e => e.date >= today) ?? null;
  const past = events.filter(e => e.date < today);
  const last = past.length ? past[past.length - 1] : null;
  return { next, last };
}

/** (actual − estimate) / |estimate| × 100, or null when either is missing or estimate is 0. */
export function surprisePct(actual: number | null, estimate: number | null): number | null {
  if (actual == null || estimate == null || estimate === 0) return null;
  return ((actual - estimate) / Math.abs(estimate)) * 100;
}

interface RawEpsEntry {
  actual?: number | null; estimate?: number | null; period?: string; year?: number; quarter?: number;
}

/** Parse Finnhub /stock/earnings into quarters sorted oldest → newest. */
export function parseEpsHistory(json: unknown): EpsQuarter[] {
  if (!Array.isArray(json)) return [];
  return (json as RawEpsEntry[])
    .filter(e => typeof e.period === 'string')
    .map(e => {
      const actual = num(e.actual);
      const estimate = num(e.estimate);
      return {
        period: e.period!,
        year: num(e.year) ?? 0,
        quarter: num(e.quarter) ?? 0,
        actual,
        estimate,
        surprisePct: surprisePct(actual, estimate),
      };
    })
    .sort((a, b) => a.period.localeCompare(b.period));
}

interface RawRecEntry {
  period?: string; strongBuy?: number; buy?: number; hold?: number; sell?: number; strongSell?: number;
}

/** Parse Finnhub /stock/recommendation into months sorted newest → oldest. */
export function parseRecommendations(json: unknown): AnalystTrend[] {
  if (!Array.isArray(json)) return [];
  return (json as RawRecEntry[])
    .filter(e => typeof e.period === 'string')
    .map(e => ({
      period:     e.period!,
      strongBuy:  num(e.strongBuy) ?? 0,
      buy:        num(e.buy) ?? 0,
      hold:       num(e.hold) ?? 0,
      sell:       num(e.sell) ?? 0,
      strongSell: num(e.strongSell) ?? 0,
    }))
    .sort((a, b) => b.period.localeCompare(a.period));
}

// ── Derived numbers ───────────────────────────────────────────────────────────

export function analystTotal(t: AnalystTrend): number {
  return t.strongBuy + t.buy + t.hold + t.sell + t.strongSell;
}

/**
 * Mean rating on a 1–5 scale (1 = strong buy, 5 = strong sell), or null with no analysts.
 * Same scale most brokers and Yahoo use.
 */
export function consensusScore(t: AnalystTrend): number | null {
  const n = analystTotal(t);
  if (n === 0) return null;
  return (t.strongBuy * 1 + t.buy * 2 + t.hold * 3 + t.sell * 4 + t.strongSell * 5) / n;
}

export function consensusRating(score: number): keyof Messages['earnings']['ratings'] {
  if (score < 1.5) return 'strongBuy';
  if (score < 2.5) return 'buy';
  if (score < 3.5) return 'hold';
  if (score < 4.5) return 'sell';
  return 'strongSell';
}

/** English, for the AI prompt; the screens use the dictionary of the chosen language. */
export function consensusLabel(score: number | null): string {
  return score == null ? '—' : en.earnings.ratings[consensusRating(score)];
}

/** Beats / misses / in-line counts over the quarters with both numbers. */
export function beatRecord(history: EpsQuarter[]): { beats: number; misses: number; inline: number; total: number } {
  let beats = 0, misses = 0, inline = 0;
  for (const q of history) {
    if (q.actual == null || q.estimate == null) continue;
    if (q.actual > q.estimate) beats++;
    else if (q.actual < q.estimate) misses++;
    else inline++;
  }
  return { beats, misses, inline, total: beats + misses + inline };
}

/** Average surprise % across quarters that have one, or null. */
export function averageSurprise(history: EpsQuarter[]): number | null {
  const vals = history.map(q => q.surprisePct).filter((v): v is number => v != null);
  if (vals.length === 0) return null;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

// ── Staleness ─────────────────────────────────────────────────────────────────

export function emptyTickerEarnings(ticker: string): TickerEarnings {
  return {
    ticker: ticker.toUpperCase(),
    next: null, last: null, calendarFetchedAt: null,
    history: [], historyFetchedAt: null,
    analyst: [], analystFetchedAt: null,
  };
}

export function calendarIsStale(e: TickerEarnings | undefined, now: number): boolean {
  if (!e || e.calendarFetchedAt == null) return true;
  return now - e.calendarFetchedAt > CALENDAR_MAX_AGE_HOURS * 3600000;
}

/**
 * EPS history goes stale after 7 days, or as soon as a report date has passed since the
 * last fetch (so a fresh beat/miss shows up the day after earnings).
 */
export function historyIsStale(e: TickerEarnings | undefined, now: number, today: string): boolean {
  if (!e || e.historyFetchedAt == null) return true;
  if (now - e.historyFetchedAt > DETAIL_MAX_AGE_DAYS * DAY_MS) return true;
  const fetchedDay = localISODate(new Date(e.historyFetchedAt));
  // A report that happened on or after the fetch day, and before today, is not in the history yet
  const reported = [e.last, e.next].find(ev => ev && ev.date >= fetchedDay && ev.date < today);
  return !!reported;
}

export function analystIsStale(e: TickerEarnings | undefined, now: number): boolean {
  if (!e || e.analystFetchedAt == null) return true;
  return now - e.analystFetchedAt > DETAIL_MAX_AGE_DAYS * DAY_MS;
}

// ── Formatting helpers (shared by UI and prompt) ─────────────────────────────

export function formatHour(h: EarningsHour): string {
  if (h === 'bmo') return 'before open';
  if (h === 'amc') return 'after close';
  if (h === 'dmh') return 'during market';
  return 'time TBA';
}

/** $1.23B / $456.7M style. */
export function formatRevenue(v: number | null): string {
  if (v == null) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9)  return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6)  return `$${(v / 1e6).toFixed(1)}M`;
  return `$${Math.round(v).toLocaleString('en-US')}`;
}

export function formatEps(v: number | null): string {
  if (v == null) return '—';
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`;
}

export function formatPct(v: number | null, digits = 1): string {
  if (v == null) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}
