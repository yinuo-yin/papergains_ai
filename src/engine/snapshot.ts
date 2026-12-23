// Company snapshot: parse Finnhub /stock/metric and explain each figure in plain words.

const METRIC_KEYS = {
  salesGrowth:     ['revenueGrowthTTMYoy'],
  epsGrowth:       ['epsGrowthTTMYoy'],
  grossMargin:     ['grossMarginTTM'],
  operatingMargin: ['operatingMarginTTM'],
  netMargin:       ['netProfitMarginTTM'],
  pe:              ['peTTM', 'peBasicExclExtraTTM'],
  ps:              ['psTTM'],
  eps:             ['epsTTM', 'epsBasicExclExtraItemsTTM'], // only to tell why there is no P/E
} as const;

export type Metrics = Record<keyof typeof METRIC_KEYS, number | null>;

export function parseMetrics(json: unknown): Metrics {
  const metric = (json as { metric?: Record<string, unknown> } | null)?.metric;
  const first = (keys: readonly string[]) =>
    keys.map(k => metric?.[k]).find((v): v is number => typeof v === 'number' && Number.isFinite(v)) ?? null;
  return Object.fromEntries(Object.entries(METRIC_KEYS).map(([name, keys]) => [name, first(keys)])) as Metrics;
}

export interface Figure {
  label: string;
  value: string | null; // null when there is nothing to show; `explain` then says why
  explain: string;
}

const NOT_REPORTED = 'Not reported for this company.';

function figure(label: string, value: number | null, format: (v: number) => string, explain: (v: number) => string, missing = NOT_REPORTED): Figure {
  return value == null
    ? { label, value: null, explain: missing }
    : { label, value: format(value), explain: explain(value) };
}

const percent = (v: number) => `${v.toFixed(1)}%`;
const times = (v: number) => `${v.toFixed(1)}×`;

function growth(label: string, noun: string, value: number | null): Figure {
  return figure(label, value, v => `${v > 0 ? '+' : ''}${percent(v)}`,
    v => `${noun} over the past year, compared with the year before: ${v > 0 ? 'higher' : v < 0 ? 'lower' : 'unchanged'}.`);
}

function margin(label: string, after: string, value: number | null): Figure {
  return figure(label, value, percent,
    v => `${v < 0 ? 'Loses' : 'Keeps'} about ${Math.abs(v).toFixed(0)} cents of each $1 of sales ${after}.`);
}

export function snapshotGroups(m: Metrics): { title: string; figures: Figure[] }[] {
  const lossMaking = (m.eps ?? m.netMargin ?? 0) < 0 || (m.pe != null && m.pe <= 0);
  return [
    { title: 'Growth', figures: [
      growth('Sales growth', 'Sales', m.salesGrowth),
      growth('Earnings per share growth', 'Profit for each share', m.epsGrowth),
    ] },
    { title: 'Margins', figures: [
      margin('Gross margin', 'after the direct cost of what it sells', m.grossMargin),
      margin('Operating margin', 'after the costs of running the business', m.operatingMargin),
      margin('Net margin', 'after all costs, interest and tax', m.netMargin),
    ] },
    { title: 'Valuation', figures: [
      figure('Price to earnings', lossMaking ? null : m.pe, times,
        v => `The share price is ${v.toFixed(1)} times the past year’s earnings per share.`,
        lossMaking ? 'Does not apply: the company made a loss over the past year.' : NOT_REPORTED),
      figure('Price to sales', m.ps, times,
        v => `The company’s market value is ${v.toFixed(1)} times its past year of sales.`),
    ] },
  ];
}
