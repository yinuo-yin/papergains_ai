import { describe, it, expect } from 'vitest';
import { parseMetrics, snapshotGroups } from './snapshot';

// Shape of Finnhub /stock/metric?metric=all (made-up numbers).
const reply = (metric: Record<string, unknown>) => ({ metric, metricType: 'all', series: {}, symbol: 'ZZZ' });
const full = {
  revenueGrowthTTMYoy: 8.14, epsGrowthTTMYoy: -3.2, grossMarginTTM: 43.3, operatingMarginTTM: 30.1,
  netProfitMarginTTM: 25, peTTM: 30.24, psTTM: 7.5, epsTTM: 6.4, '52WeekHigh': 260,
};
const figures = (json: unknown) => Object.fromEntries(
  snapshotGroups(parseMetrics(json)).flatMap(g => g.figures).map(f => [f.label, f]),
);

describe('company snapshot', () => {
  it('shows every figure with a sentence', () => {
    const f = figures(reply(full));
    expect(Object.values(f).map(x => x.value)).toEqual(['+8.1%', '-3.2%', '43.3%', '30.1%', '25.0%', '30.2×', '7.5×']);
    expect(f['Earnings per share growth'].explain).toContain('lower');
    expect(f['Gross margin'].explain).toContain('about 43 cents of each $1');
  });

  it('says a bank has no gross margin', () => {
    const f = figures(reply({ ...full, grossMarginTTM: null }));
    expect(f['Gross margin']).toMatchObject({ value: null, explain: 'Not reported for this company.' });
  });

  it('says why a loss-making company has no price to earnings', () => {
    const f = figures(reply({ ...full, peTTM: undefined, epsTTM: -1.2, netProfitMarginTTM: -12 }));
    expect(f['Price to earnings']).toMatchObject({ value: null, explain: 'Does not apply: the company made a loss over the past year.' });
    expect(f['Net margin'].explain).toContain('Loses about 12 cents');
  });

  it('falls back to the second price to earnings key', () => {
    expect(figures(reply({ peBasicExclExtraTTM: 12 }))['Price to earnings'].value).toBe('12.0×');
  });

  it('never shows 0, blank or NaN for empty or odd replies', () => {
    for (const json of [null, {}, reply({}), reply({ peTTM: 'n/a', psTTM: NaN, grossMarginTTM: Infinity })]) {
      for (const f of Object.values(figures(json))) expect(f).toMatchObject({ value: null, explain: 'Not reported for this company.' });
    }
  });
});
