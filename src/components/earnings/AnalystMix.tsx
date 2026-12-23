import type { AnalystTrend } from '../../types';
import { analystTotal, consensusScore, consensusLabel } from '../../engine/earnings';

const SEGMENTS: { key: keyof Omit<AnalystTrend, 'period'>; label: string; color: string }[] = [
  { key: 'strongBuy',  label: 'Strong buy',  color: '#235E17' },
  { key: 'buy',        label: 'Buy',         color: '#6DB33A' },
  { key: 'hold',       label: 'Hold',        color: '#C3CAC6' },
  { key: 'sell',       label: 'Sell',        color: '#E58A7D' },
  { key: 'strongSell', label: 'Strong sell', color: '#C2392B' },
];

function monthLabel(period: string): string {
  const d = new Date(`${period}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Stacked bar of analyst ratings: this month vs ~3 months ago. */
export function AnalystMix({ trends }: { trends: AnalystTrend[] }) {
  if (trends.length === 0) {
    return <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>No analyst ratings available.</p>;
  }
  const rows = [trends[0], trends[3] ?? trends[trends.length - 1]].filter(
    (t, i, arr) => arr.findIndex(x => x.period === t.period) === i,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {rows.map(t => {
        const total = analystTotal(t);
        const score = consensusScore(t);
        return (
          <div key={t.period}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--text-dim)', marginBottom: '3px' }}>
              <span>{monthLabel(t.period)} · {total} analysts</span>
              <span style={{ fontSize: '12.5px', color: 'var(--text)' }}>
                {consensusLabel(score)}{score != null ? ` (${score.toFixed(2)})` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: 'var(--bg-elevated)' }}>
              {total > 0 && SEGMENTS.map(s => t[s.key] > 0 && (
                <div key={s.key} title={`${s.label}: ${t[s.key]}`} style={{ width: `${(t[s.key] / total) * 100}%`, background: s.color }} />
              ))}
            </div>
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-dim)' }}>
        {SEGMENTS.map(s => (
          <span key={s.key}>
            <span style={{ display: 'inline-block', width: 8, height: 8, background: s.color, borderRadius: 2, marginRight: 3, verticalAlign: 'middle' }} />
            {s.label} {trends[0][s.key]}
          </span>
        ))}
      </div>
      <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0 }}>
        Score is the average rating, 1 = strong buy to 5 = strong sell.
      </p>
    </div>
  );
}
