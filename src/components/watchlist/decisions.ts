import type { HoldingBucket } from '../../types';
import { t } from '../../i18n';

const COLORS: { id: HoldingBucket; color: string; background: string }[] = [
  { id: 'add',        color: 'var(--gain)',    background: 'var(--gain-dim)' },
  { id: 'dip-buy',    color: 'var(--dip-buy)', background: 'var(--dip-buy-dim)' },
  { id: 'hold',       color: 'var(--hold)',    background: 'var(--hold-dim)' },
  { id: 'exit-watch', color: 'var(--warn)',    background: 'var(--warn-dim)' },
];

/** The four labels a holding can carry, in the order the app shows them. */
export const decisions = () => COLORS.map(d => ({ ...d, ...t().decisions[d.id] }));

export const decisionFor = (bucket: HoldingBucket | null | undefined) => decisions().find(d => d.id === bucket);
