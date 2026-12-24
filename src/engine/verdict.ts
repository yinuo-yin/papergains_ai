import type { EpsQuarter } from '../types';
import { formatEps } from './earnings';
import { t } from '../i18n';

// The latest quarter in plain words. The first matching rule wins.

export interface Verdict {
  short: string;   // for the table row
  detail: string;  // for the opened row
  notable?: true;  // worth a look
}

const EPSILON = 1e-9; // so a difference of exactly 1 cent or 2% is not lost to float noise

export function earningsVerdict(history: EpsQuarter[]): Verdict | null {
  const latest = history.at(-1);
  if (!latest) return null;
  const words = t().verdict;
  const { actual, estimate, surprisePct: pct } = latest;
  if (actual == null || estimate == null) return { short: words.notAvailable, detail: words.missing };

  const diff = actual - estimate;
  const cents = Math.abs(diff) * 100;
  const size = pct == null ? null : Math.abs(pct);
  const dollars = cents < 0.5 ? null : formatEps(Math.abs(diff));
  const percent = size == null ? '' : `${Number(size.toFixed(1))}%`;
  const outcome = actual < 0 && estimate < 0
    ? (diff > 0 ? 'lostLess' : 'lostMore')
    : (diff > 0 ? 'beat' : 'missed');

  if (cents <= 1 + EPSILON || (size != null && size <= 2 + EPSILON)) {
    const gap = cents < EPSILON ? words.matched : words.gap(outcome, dollars, percent);
    return { short: words.about, detail: words.aboutDetail(gap) };
  }

  if (Math.abs(estimate) < 0.1) {
    const amount = words.cents(Math.round(cents));
    return { short: words.short(outcome, amount), detail: words.tinyDetail(words.short(outcome, words.perShare(amount))) };
  }

  const direction = Math.sign(diff);
  const prior = history.slice(-4, -1).filter(q => q.actual != null && q.estimate != null)
    .map(q => Math.sign(q.actual! - q.estimate!));
  const enough = prior.length === 3;
  const same = prior.filter(d => d === direction).length;
  const reversal = enough && prior.every(d => d === -direction);

  const big = size! >= 10 - EPSILON;
  const meaning = big ? words.big
    : reversal ? words.reversal
    : !enough ? words.thinHistory
    : same >= 2 ? words.usual(same)
    : words.mixed;
  return {
    short: words.short(outcome, percent),
    detail: words.detail(words.gap(outcome, dollars, percent), meaning),
    ...((big || reversal) && { notable: true as const }),
  };
}
