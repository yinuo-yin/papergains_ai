import { describe, it, expect } from 'vitest';
import type { TickerEarnings } from '../types';
import type { Health } from './health';
import { emptyTickerEarnings } from './earnings';
import { standoutPoints } from './standout';

const TODAY = '2026-12-23';

const calm: Health = { largest: { name: 'AAPL', pct: 10, flagged: false }, topFive: { pct: 30, count: 5, flagged: false }, sector: null, sectorWeights: [], overlaps: [] };
const flagged: Health = {
  ...calm,
  largest: { name: 'AAPL', pct: 25, flagged: true },
  topFive: { pct: 60, count: 5, flagged: true },
  sector: { largest: { name: 'Technology', pct: 45 }, over: [{ name: 'Technology', pct: 45 }] },
  overlaps: [{ ticker: 'AAPL', accounts: ['Taxable', 'Roth IRA'], pct: 25 }],
};

/** Reported on `date`; the latest quarter beat a 1.00 estimate with `actual`. */
function reported(ticker: string, date: string, actual: number, fetched = TODAY): TickerEarnings {
  return {
    ...emptyTickerEarnings(ticker),
    last: { date, hour: 'amc', year: 2026, quarter: 3, epsEstimate: 1, epsActual: actual, revenueEstimate: null, revenueActual: null },
    history: [{ period: '2026-09-30', year: 2026, quarter: 3, actual, estimate: 1, surprisePct: (actual - 1) * 100 }],
    historyFetchedAt: Date.parse(`${fetched}T12:00:00`),
  };
}

const ids = (health: Health, ...entries: TickerEarnings[]) =>
  standoutPoints(health, Object.fromEntries(entries.map(e => [e.ticker, e])), TODAY).map(p => p.id);

describe('standoutPoints', () => {
  it('is empty when nothing is flagged or recently reported', () => {
    expect(ids(calm)).toEqual([]);
  });

  it('lists health flags first and stops at four', () => {
    expect(ids(flagged, reported('KO', '2026-12-20', 1.2)))
      .toEqual(['company', 'sector-Technology', 'top-five', 'earnings-KO']);
  });

  it('puts cash of 1% or more first, within the four', () => {
    const points = standoutPoints(flagged, {}, TODAY, 1);
    expect(points.map(p => p.id)).toEqual(['cash', 'company', 'sector-Technology', 'top-five']);
    expect(points[0]).toMatchObject({ ideas: true, text: 'You have 1.0% in cash' });
    expect(standoutPoints(calm, {}, TODAY, 0.9)).toEqual([]);
  });

  it('puts results worth a look before overlap, and ordinary ones after, newest first', () => {
    const health = { ...calm, overlaps: flagged.overlaps };
    expect(ids(health, reported('JPM', '2026-12-10', 1.01), reported('KO', '2026-12-15', 1.01), reported('MSFT', '2026-12-01', 1.5)))
      .toEqual(['earnings-MSFT', 'overlap', 'earnings-KO', 'earnings-JPM']);
  });

  it('counts a report 30 days old, not 31', () => {
    expect(ids(calm, reported('KO', '2026-11-23', 1.2), reported('JPM', '2026-11-22', 1.2))).toEqual(['earnings-KO']);
  });

  it('skips history that was fetched before the result could be in it', () => {
    expect(ids(calm, reported('KO', '2026-12-20', 1.2, '2026-12-20'))).toEqual([]);
  });

  it('links earnings to the company and health points to the health check', () => {
    const [company, , , earnings] = standoutPoints(flagged, { KO: reported('KO', '2026-12-20', 1.2) }, TODAY);
    expect(company.ticker).toBeUndefined();
    expect(earnings).toMatchObject({ ticker: 'KO', text: 'KO latest earnings: Beat by 20%, worth a look' });
  });
});
