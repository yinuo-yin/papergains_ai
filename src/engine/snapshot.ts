// Company snapshot: parse Finnhub /stock/metric and explain each figure in plain words.
import { t } from '../i18n';

const METRIC_KEYS = {
  salesGrowth:     ['revenueGrowthTTMYoy'],
  epsGrowth:       ['epsGrowthTTMYoy'],
  grossMargin:     ['grossMarginTTM'],
  operatingMargin: ['operatingMarginTTM'],
  netMargin:       ['netProfitMarginTTM'],
  pe:              ['peTTM', 'peBasicExclExtraTTM'],
  ps:              ['psTTM'],
  eps:             ['epsTTM', 'epsBasicExclExtraItemsTTM'], // only to tell why there is no P/E
  high52:          ['52WeekHigh'], // for the buddy
  low52:           ['52WeekLow'],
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

function figure(label: string, value: number | null, format: (v: number) => string, explain: (v: number) => string, missing = t().snapshot.notReported): Figure {
  return value == null
    ? { label, value: null, explain: missing }
    : { label, value: format(value), explain: explain(value) };
}

const percent = (v: number) => `${v.toFixed(1)}%`;
const times = (v: number) => `${v.toFixed(1)}×`;

function growth(label: string, what: 'sales' | 'eps', value: number | null): Figure {
  return figure(label, value, v => `${v > 0 ? '+' : ''}${percent(v)}`,
    v => t().snapshot.growth(what, v > 0 ? 'higher' : v < 0 ? 'lower' : 'unchanged'));
}

function margin(label: string, kind: 'gross' | 'operating' | 'net', value: number | null): Figure {
  return figure(label, value, percent, v => t().snapshot.margin(kind, v < 0, Math.abs(v).toFixed(0)));
}

export function snapshotGroups(m: Metrics): { title: string; figures: Figure[] }[] {
  const lossMaking = (m.eps ?? m.netMargin ?? 0) < 0 || (m.pe != null && m.pe <= 0);
  const words = t().snapshot;
  const { labels, groups } = words;
  return [
    { title: groups.growth, figures: [
      growth(labels.salesGrowth, 'sales', m.salesGrowth),
      growth(labels.epsGrowth, 'eps', m.epsGrowth),
    ] },
    { title: groups.margins, figures: [
      margin(labels.grossMargin, 'gross', m.grossMargin),
      margin(labels.operatingMargin, 'operating', m.operatingMargin),
      margin(labels.netMargin, 'net', m.netMargin),
    ] },
    { title: groups.valuation, figures: [
      figure(labels.pe, lossMaking ? null : m.pe, times, v => words.pe(v.toFixed(1)), lossMaking ? words.peLoss : words.notReported),
      figure(labels.ps, m.ps, times, v => words.ps(v.toFixed(1))),
    ] },
  ];
}
