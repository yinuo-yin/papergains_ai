// Grades each company against the others in its sector on our list. All in code; the AI never grades.
import type { Metrics } from './_metrics.js';

export const GRADE_FIGURES = {
  growth: ['salesGrowth3y', 'salesGrowth', 'epsGrowth3y', 'epsGrowth'],
  profitability: ['operatingMargin', 'netMargin', 'roe'],
  debt: ['debtToEquity', 'interestCover'],
  value: ['pe', 'ps'],
} as const;

export type GradeName = keyof typeof GRADE_FIGURES;
export type FigureName = (typeof GRADE_FIGURES)[GradeName][number];
/** 1 (weakest) to 4 (strongest), or null for not enough data. */
export type Step = 1 | 2 | 3 | 4 | null;

export interface Scorecard {
  grades: Record<GradeName, Step>;
  figures: Partial<Record<FigureName, number>>;
  loss?: true;
  negativeEquity?: true;
  /** How many other companies it was compared with. Missing in sets saved before v5.4.1. */
  peers?: number;
  /** 0 to 1, favouring steady quality. */
  score: number;
}

const WEIGHTS: Record<GradeName, number> = { profitability: 0.35, debt: 0.25, growth: 0.25, value: 0.15 };
const LOWER_IS_BETTER = new Set<FigureName>(['debtToEquity', 'pe', 'ps']);
const MIN_PEERS = 5;
/** Just under the middle, so the grade is Fair at best. */
const BELOW_MIDDLE = 0.49;
const GRADE_NAMES = Object.keys(GRADE_FIGURES) as GradeName[];

const isLoss = (m: Metrics) => (m.eps ?? m.netMargin ?? 0) < 0 || (m.pe !== null && m.pe <= 0);
const hasNegativeEquity = (m: Metrics) => (m.debtToEquity ?? 0) < 0 || (m.bookValue ?? 0) < 0;
/** A loss leaves no price to earnings, and negative equity makes its ratios meaningless. */
const isMeaningless = (name: FigureName, m: Metrics) =>
  (name === 'pe' && isLoss(m)) || ((name === 'roe' || name === 'debtToEquity') && hasNegativeEquity(m));

/** Higher is better; a meaningless figure ranks below every real one. */
function goodness(name: FigureName, m: Metrics): number | null {
  if (isMeaningless(name, m)) return -Infinity;
  const value = m[name];
  return value === null || !LOWER_IS_BETTER.has(name) ? value : -value;
}

const average = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;
/** The share of the other peers this value beats, ties counting half. */
const rank = (value: number, all: number[]) =>
  (all.filter(v => v < value).length + (all.filter(v => v === value).length - 1) / 2) / (all.length - 1);

/** Scorecards for one sector's companies, or none when fewer than MIN_PEERS can be scored. */
export function scoreSector(sector: string, metrics: Map<string, Metrics>): Map<string, Scorecard> {
  const financials = sector === 'Financials';
  const peers = [...metrics.values()];
  const values = new Map(GRADE_NAMES.flatMap(g => [...GRADE_FIGURES[g]])
    .map(name => [name, peers.map(m => goodness(name, m)).filter(v => v !== null)]));
  const cards = new Map<string, Scorecard>();
  for (const [ticker, m] of metrics) {
    const graded = GRADE_NAMES.filter(g => !(financials && g === 'debt'));
    const ranks = graded.flatMap(grade => {
      const found = GRADE_FIGURES[grade].flatMap(name => {
        const value = goodness(name, m);
        const all = values.get(name)!;
        return value === null || all.length < MIN_PEERS ? [] : [rank(value, all)];
      });
      if (!found.length) return [];
      // The other figure in the grade must not make a loss or negative equity read as better than most peers.
      const capped = (grade === 'value' && isLoss(m)) || (grade === 'debt' && hasNegativeEquity(m));
      return [{ grade, rank: Math.min(average(found), capped ? BELOW_MIDDLE : 1) }];
    });
    if (ranks.length < (financials ? 2 : 3)) continue;
    const grades: Scorecard['grades'] = { growth: null, profitability: null, debt: null, value: null };
    for (const r of ranks) grades[r.grade] = Math.min(4, Math.floor(r.rank * 4) + 1) as Step;
    cards.set(ticker, {
      grades,
      figures: Object.fromEntries(graded.flatMap(g => [...GRADE_FIGURES[g]])
        .filter(name => m[name] !== null && !isMeaningless(name, m))
        .map(name => [name, m[name]!])),
      ...(isLoss(m) && { loss: true }),
      ...(hasNegativeEquity(m) && { negativeEquity: true }),
      peers: metrics.size - 1,
      score: ranks.reduce((s, r) => s + r.rank * WEIGHTS[r.grade], 0) / ranks.reduce((s, r) => s + WEIGHTS[r.grade], 0),
    });
  }
  return cards.size < MIN_PEERS ? new Map() : cards;
}
