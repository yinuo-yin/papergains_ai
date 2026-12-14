import { describe, it, expect } from 'vitest';
import {
  localISODate, daysBetween, parseCalendar, parseEpsHistory, parseRecommendations,
  surprisePct, consensusScore, consensusLabel, beatRecord, averageSurprise,
  calendarIsStale, historyIsStale, analystIsStale, emptyTickerEarnings,
  formatRevenue, formatEps, formatPct, formatHour,
} from './earnings';
import type { TickerEarnings } from '../types';

const DAY = 86400000;

describe('dates', () => {
  it('localISODate pads month and day', () => {
    expect(localISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('daysBetween counts calendar days across months', () => {
    expect(daysBetween('2026-12-09', '2026-12-09')).toBe(0);
    expect(daysBetween('2026-12-09', '2027-01-28')).toBe(50);
    expect(daysBetween('2026-12-09', '2026-12-01')).toBe(-8);
  });
});

describe('parseCalendar', () => {
  const json = {
    earningsCalendar: [
      { date: '2027-01-28', hour: 'amc', year: 2026, quarter: 4, symbol: 'AAPL', epsEstimate: 2.4, epsActual: null, revenueEstimate: 1.3e11, revenueActual: null },
      { date: '2026-12-02', hour: 'bmo', year: 2026, quarter: 3, symbol: 'AAPL', epsEstimate: 1.5, epsActual: 1.6, revenueEstimate: 9e10, revenueActual: 9.1e10 },
      { date: '2026-12-20', hour: '', year: 2026, quarter: 4, symbol: 'MSFT', epsEstimate: 3 },
    ],
  };

  it('picks next on/after today and last before today for the ticker only', () => {
    const { next, last } = parseCalendar(json, 'aapl', '2026-12-09');
    expect(next?.date).toBe('2027-01-28');
    expect(next?.hour).toBe('amc');
    expect(next?.epsEstimate).toBe(2.4);
    expect(next?.epsActual).toBeNull();
    expect(last?.date).toBe('2026-12-02');
    expect(last?.epsActual).toBe(1.6);
  });

  it('treats a report today as next', () => {
    const { next } = parseCalendar(json, 'AAPL', '2027-01-28');
    expect(next?.date).toBe('2027-01-28');
  });

  it('maps unknown hour to null', () => {
    expect(parseCalendar(json, 'MSFT', '2026-12-09').next?.hour).toBeNull();
  });

  it('handles empty or malformed responses', () => {
    expect(parseCalendar({}, 'AAPL', '2026-12-09')).toEqual({ next: null, last: null });
    expect(parseCalendar(null, 'AAPL', '2026-12-09')).toEqual({ next: null, last: null });
    expect(parseCalendar({ earningsCalendar: [] }, 'AAPL', '2026-12-09')).toEqual({ next: null, last: null });
  });
});

describe('surprisePct', () => {
  it('computes against |estimate|', () => {
    expect(surprisePct(1.1, 1.0)).toBeCloseTo(10);
    expect(surprisePct(0.9, 1.0)).toBeCloseTo(-10);
    // Smaller loss than expected is a positive surprise
    expect(surprisePct(-0.5, -1.0)).toBeCloseTo(50);
  });
  it('returns null when it cannot be computed', () => {
    expect(surprisePct(null, 1)).toBeNull();
    expect(surprisePct(1, null)).toBeNull();
    expect(surprisePct(1, 0)).toBeNull();
  });
});

describe('parseEpsHistory', () => {
  it('sorts oldest first and computes surprise in code', () => {
    const q = parseEpsHistory([
      { actual: 1.64, estimate: 1.6, period: '2026-09-30', year: 2026, quarter: 4, surprisePercent: 999 },
      { actual: 1.4, estimate: 1.5, period: '2026-06-30', year: 2026, quarter: 3 },
    ]);
    expect(q.map(x => x.period)).toEqual(['2026-06-30', '2026-09-30']);
    expect(q[1].surprisePct).toBeCloseTo(2.5);
    expect(q[0].surprisePct).toBeCloseTo(-6.6667, 3);
  });
  it('returns [] for non-arrays', () => {
    expect(parseEpsHistory({ error: 'x' })).toEqual([]);
  });
});

describe('analyst consensus', () => {
  const recs = parseRecommendations([
    { period: '2026-11-01', strongBuy: 10, buy: 20, hold: 8, sell: 2, strongSell: 0 },
    { period: '2026-12-01', strongBuy: 12, buy: 20, hold: 6, sell: 1, strongSell: 1 },
  ]);

  it('sorts newest first', () => {
    expect(recs[0].period).toBe('2026-12-01');
  });
  it('computes 1–5 mean score and label', () => {
    // (12*1 + 20*2 + 6*3 + 1*4 + 1*5) / 40 = 79/40
    expect(consensusScore(recs[0])).toBeCloseTo(1.975);
    expect(consensusLabel(consensusScore(recs[0]))).toBe('Buy');
    expect(consensusLabel(1.2)).toBe('Strong buy');
    expect(consensusLabel(3.0)).toBe('Hold');
    expect(consensusLabel(null)).toBe('—');
  });
  it('null score with no analysts', () => {
    expect(consensusScore({ period: 'x', strongBuy: 0, buy: 0, hold: 0, sell: 0, strongSell: 0 })).toBeNull();
  });
});

describe('beatRecord / averageSurprise', () => {
  const h = parseEpsHistory([
    { actual: 1.1, estimate: 1.0, period: '2026-03-31' },
    { actual: 0.9, estimate: 1.0, period: '2026-06-30' },
    { actual: 1.0, estimate: 1.0, period: '2026-09-30' },
    { actual: null, estimate: 1.0, period: '2026-12-31' },
  ]);
  it('counts beats, misses and in-line', () => {
    expect(beatRecord(h)).toEqual({ beats: 1, misses: 1, inline: 1, total: 3 });
  });
  it('averages available surprises', () => {
    expect(averageSurprise(h)).toBeCloseTo(0);
    expect(averageSurprise([])).toBeNull();
  });
});

describe('staleness', () => {
  const now = Date.parse('2026-12-09T15:00:00Z');
  const base = (patch: Partial<TickerEarnings>): TickerEarnings => ({ ...emptyTickerEarnings('AAPL'), ...patch });

  it('calendar: missing or older than 20h is stale', () => {
    expect(calendarIsStale(undefined, now)).toBe(true);
    expect(calendarIsStale(base({ calendarFetchedAt: now - 2 * 3600000 }), now)).toBe(false);
    expect(calendarIsStale(base({ calendarFetchedAt: now - 21 * 3600000 }), now)).toBe(true);
  });

  it('analyst: older than 7 days is stale', () => {
    expect(analystIsStale(base({ analystFetchedAt: now - 6 * DAY }), now)).toBe(false);
    expect(analystIsStale(base({ analystFetchedAt: now - 8 * DAY }), now)).toBe(true);
  });

  it('history: stale after 7 days', () => {
    expect(historyIsStale(base({ historyFetchedAt: now - 3 * DAY }), now, '2026-12-09')).toBe(false);
    expect(historyIsStale(base({ historyFetchedAt: now - 8 * DAY }), now, '2026-12-09')).toBe(true);
  });

  it('history: stale once a report has happened since the fetch', () => {
    const fetchedAt = Date.parse('2026-12-05T15:00:00Z');
    const ev = { date: '2026-12-08', hour: 'amc' as const, year: 2026, quarter: 4, epsEstimate: 1, epsActual: null, revenueEstimate: null, revenueActual: null };
    expect(historyIsStale(base({ historyFetchedAt: fetchedAt, last: ev }), now, '2026-12-09')).toBe(true);
    // Report later today: not yet
    expect(historyIsStale(base({ historyFetchedAt: fetchedAt, next: { ...ev, date: '2026-12-09' } }), now, '2026-12-09')).toBe(false);
  });
});

describe('formatting', () => {
  it('formats revenue, eps, pct, hour', () => {
    expect(formatRevenue(1.234e11)).toBe('$123.40B');
    expect(formatRevenue(4.567e8)).toBe('$456.7M');
    expect(formatRevenue(null)).toBe('—');
    expect(formatEps(-0.5)).toBe('-$0.50');
    expect(formatPct(2.345)).toBe('+2.3%');
    expect(formatPct(-1)).toBe('-1.0%');
    expect(formatHour('amc')).toBe('after close');
    expect(formatHour(null)).toBe('time TBA');
  });
});
