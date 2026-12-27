import { describe, it, expect } from 'vitest';
import { MAX_LOG, addToLog, compare, mergeLogs, priceRow, summarizeRecord, type LogEntry, type PriceRow } from './ideaRecord';

const idea = (ticker: string) => ({ ticker, name: ticker, sector: 'Technology', kind: 'company' as const });
const entry = (ticker: string, date = '2026-03-02'): LogEntry => ({ ...idea(ticker), date });
const closes = (...list: [string, number][]) => list.map(([date, close]) => ({ date, close }));
const voo = closes(['2026-03-02', 100], ['2026-03-06', 102], ['2026-03-09', 104]);

describe('addToLog', () => {
  it('keeps the earliest date of a name, oldest first, without extra fields', () => {
    const log = addToLog([], [{ ...idea('KO'), why: 'AI text' } as never], '2026-03-05');
    expect(log).toEqual([entry('KO', '2026-03-05')]);
    expect(addToLog(log, [idea('KO')], '2026-04-01')).toBe(log);
    expect(addToLog(log, [idea('KO'), idea('PEP')], '2026-03-01').map(e => `${e.ticker} ${e.date}`))
      .toEqual(['KO 2026-03-01', 'PEP 2026-03-01']);
  });

  it('drops the oldest beyond the limit', () => {
    const full = addToLog([], Array.from({ length: MAX_LOG }, (_, i) => idea(`T${i}`)), '2026-03-02');
    const next = addToLog(full, [idea('NEW')], '2026-03-03');
    expect(next).toHaveLength(MAX_LOG);
    expect(next.at(-1)!.ticker).toBe('NEW');
    expect(next[0].ticker).toBe('T1');
  });
});

describe('mergeLogs', () => {
  it('caps the union, dropping the oldest, and returns the base list if nothing is new', () => {
    const full = addToLog([], Array.from({ length: MAX_LOG }, (_, i) => idea(`T${i}`)), '2026-03-02');
    const merged = mergeLogs(full, [entry('NEW', '2026-03-03'), entry('T5', '2026-03-09')]);
    expect(merged).toHaveLength(MAX_LOG);
    expect([merged[0].ticker, merged.at(-1)!.ticker]).toEqual(['T1', 'NEW']);
    expect(mergeLogs(full, [entry('T5')])).toBe(full);
  });
});

describe('priceRow and compare', () => {
  it('compares the close on the day shown with the latest one, VOO over the same days', () => {
    const row = priceRow('2026-03-02', closes(['2026-03-02', 50], ['2026-03-06', 55]), voo)!;
    expect(row).toEqual({ date: '2026-03-02', then: 50, now: 55, vooThen: 100, vooNow: 102, asOf: '2026-03-06' });
    expect(compare(row)).toMatchObject({ early: false, diff: 8 });
    expect(compare(row).change).toBeCloseTo(10);
    expect(compare(row).voo).toBeCloseTo(2);
    expect(compare({ ...row, now: 50 }).diff).toBe(-2);
  });

  it('uses the last close before a weekend, and is too early until a later market day', () => {
    const friday = closes(['2026-03-02', 40], ['2026-03-06', 50]);
    const saturday = priceRow('2026-03-07', friday, voo)!;
    expect(saturday).toMatchObject({ then: 50, vooThen: 102 });
    expect(compare(saturday).early).toBe(true);
    const monday = priceRow('2026-03-07', [...friday, ...closes(['2026-03-09', 55])], voo)!;
    expect(monday).toMatchObject({ then: 50, now: 55, vooNow: 104 });
    expect(compare(monday).early).toBe(false);
  });

  it('has no row without a price on or before the day', () => {
    expect(priceRow('2026-03-02', [], voo)).toBeNull();
    expect(priceRow('2026-03-02', closes(['2026-03-03', 5]), voo)).toBeNull();
    expect(priceRow('2026-03-02', closes(['2026-03-02', 5]), [])).toBeNull();
  });
});

describe('summarizeRecord', () => {
  const row = (now: number, more: Partial<PriceRow> = {}): PriceRow =>
    ({ date: '2026-03-02', then: 100, now, vooThen: 100, vooNow: 102, asOf: '2026-03-06', ...more });

  it('counts and averages only names it can judge, leaving out VOO, early and unpriced ones', () => {
    const log = ['UP', 'DOWN', 'VOO', 'NEW', 'GONE', 'OLD'].map(t => entry(t));
    const summary = summarizeRecord(log, {
      UP: row(105), DOWN: row(96), VOO: row(102), NEW: row(100, { asOf: '2026-03-02' }), OLD: row(200, { date: '2026-03-05' }),
    });
    expect(summary).toMatchObject({ counted: 2, beat: 1, average: -1.5, missing: 2 });
    expect(summary.rows.map(r => !!r.row)).toEqual([true, true, true, true, false, false]);
  });
});
