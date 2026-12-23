import type { EpsQuarter } from '../types';
import { formatEps } from './earnings';

// The latest quarter in plain words. The first matching rule wins.

export interface Verdict {
  short: string;   // for the table row
  detail: string;  // for the opened row
  notable?: true;  // worth a look
}

export const SURPRISE_NOTE = 'A surprise is measured against analysts’ estimates. It does not predict the share price.';

const EPSILON = 1e-9; // so a difference of exactly 1 cent or 2% is not lost to float noise

export function earningsVerdict(history: EpsQuarter[]): Verdict | null {
  const latest = history.at(-1);
  if (!latest) return null;
  const { actual, estimate, surprisePct: pct } = latest;
  if (actual == null || estimate == null) {
    return { short: 'Not available', detail: 'The latest quarter is missing the reported figure or the estimate, so there is nothing to compare.' };
  }

  const diff = actual - estimate;
  const cents = Math.abs(diff) * 100;
  const size = pct == null ? null : Math.abs(pct);
  const dollars = `${cents < 0.5 ? 'less than 1 cent' : formatEps(Math.abs(diff))} a share`;
  const percent = size == null ? '' : `${Number(size.toFixed(1))}%`;
  const lostAsExpected = actual < 0 && estimate < 0;
  const comparison = lostAsExpected
    ? `lost ${diff > 0 ? 'less' : 'more'} than expected`
    : diff > 0 ? 'beat the estimate' : 'missed the estimate';
  const measured = (amount: string) => lostAsExpected
    ? `Lost ${amount} ${diff > 0 ? 'less' : 'more'} than expected`
    : `${diff > 0 ? 'Beat' : 'Missed'} by ${amount}`;

  if (cents <= 1 + EPSILON || (size != null && size <= 2 + EPSILON)) {
    const gap = cents < EPSILON
      ? 'Matched the estimate exactly'
      : `${sentenceCase(comparison)} by ${dollars}${percent && ` (${percent})`}`;
    return { short: 'About as expected', detail: `${gap}. About as expected: little to read into.` };
  }

  if (Math.abs(estimate) < 0.1) {
    const whole = Math.round(cents);
    const amount = `${whole} ${whole === 1 ? 'cent' : 'cents'}`;
    return { short: measured(amount), detail: `${measured(`${amount} a share`)}. The estimate was so small that a percentage would mislead.` };
  }

  const short = measured(percent);
  const lead = `${sentenceCase(comparison)} by ${dollars} (${percent}).`;
  const direction = Math.sign(diff);
  const prior = history.slice(-4, -1).filter(q => q.actual != null && q.estimate != null)
    .map(q => Math.sign(q.actual! - q.estimate!));
  const enough = prior.length === 3;
  const same = prior.filter(d => d === direction).length;
  const reversal = enough && prior.every(d => d === -direction);

  let meaning: string;
  if (size! >= 10 - EPSILON) meaning = 'Worth a look: a gap of 10% or more is large.';
  else if (reversal) meaning = 'Worth a look: it went the opposite way in each of the 3 quarters before.';
  else if (!enough) meaning = 'There is not enough history to say whether this is usual.';
  else if (same >= 2) meaning = `Usual for this company: ${same} of the 3 quarters before went the same way.`;
  else meaning = 'Mixed record: one quarter says little.';
  return { short, detail: `${lead} ${meaning}`, ...(meaning.startsWith('Worth a look') && { notable: true }) };
}

const sentenceCase = (s: string) => s[0].toUpperCase() + s.slice(1);
