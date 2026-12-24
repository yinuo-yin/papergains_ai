import type { HoldingBucket } from '../../types';
import { decisions, decisionFor } from './decisions';
import { t } from '../../i18n';

/** Sets a holding's decision without dragging: the keyboard and touch way to use the board. */
export function DecisionSelect({ ticker, bucket, onSetBucket }: {
  ticker: string;
  bucket: HoldingBucket | null | undefined;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
}) {
  const current = decisionFor(bucket);
  return (
    <select
      aria-label={t().holdings.decisionFor(ticker)}
      value={bucket ?? ''}
      onChange={e => onSetBucket(ticker, (e.target.value || null) as HoldingBucket | null)}
      style={{ minHeight: '34px', padding: '0 6px', border: '1px solid var(--border)', borderRadius: '99px', fontSize: '13px', fontWeight: 600, color: current?.color ?? 'var(--text-dim)', background: current?.background ?? 'var(--bg-subtle)', cursor: 'pointer' }}
    >
      <option value="">{t().holdings.undecided}</option>
      {decisions().map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
    </select>
  );
}
