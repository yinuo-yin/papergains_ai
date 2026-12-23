import type { HoldingBucket } from '../../types';

/** The four labels a holding can carry, in the order the app shows them. */
export const DECISIONS: { id: HoldingBucket; label: string; hint: string; color: string; background: string }[] = [
  { id: 'add',        label: 'Add',        hint: 'Buy more',         color: 'var(--gain)',    background: 'var(--gain-dim)' },
  { id: 'dip-buy',    label: 'Dip-buy',    hint: 'Buy on weakness',  color: 'var(--dip-buy)', background: 'var(--dip-buy-dim)' },
  { id: 'hold',       label: 'Hold',       hint: 'Steady',           color: 'var(--hold)',    background: 'var(--hold-dim)' },
  { id: 'exit-watch', label: 'Exit watch', hint: 'Considering sell', color: 'var(--warn)',    background: 'var(--warn-dim)' },
];

export const decisionFor = (bucket: HoldingBucket | null | undefined) => DECISIONS.find(d => d.id === bucket);
