import type { AnalystTrend } from '../../types';
import { analystTotal, consensusScore, consensusRating } from '../../engine/earnings';
import { locale, t } from '../../i18n';

const SEGMENTS: { key: keyof Omit<AnalystTrend, 'period'>; color: string }[] = [
  { key: 'strongBuy',  color: '#235E17' },
  { key: 'buy',        color: '#6DB33A' },
  { key: 'hold',       color: '#C3CAC6' },
  { key: 'sell',       color: '#E58A7D' },
  { key: 'strongSell', color: '#C2392B' },
];

function monthLabel(period: string): string {
  const d = new Date(`${period}T00:00:00Z`);
  return d.toLocaleDateString(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Stacked bar of analyst ratings: this month vs ~3 months ago. */
export function AnalystMix({ trends }: { trends: AnalystTrend[] }) {
  if (trends.length === 0) {
    return <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>{t().earnings.noRatings}</p>;
  }
  const rows = [trends[0], trends[3] ?? trends[trends.length - 1]].filter(
    (t, i, arr) => arr.findIndex(x => x.period === t.period) === i,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {rows.map(month => {
        const total = analystTotal(month);
        const score = consensusScore(month);
        return (
          <div key={month.period}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--text-dim)', marginBottom: '3px' }}>
              <span>{t().earnings.analystCount(monthLabel(month.period), total)}</span>
              <span style={{ fontSize: '12.5px', color: 'var(--text)' }}>
                {score != null ? `${t().earnings.ratings[consensusRating(score)]} (${score.toFixed(2)})` : '—'}
              </span>
            </div>
            <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: 'var(--bg-elevated)' }}>
              {total > 0 && SEGMENTS.map(s => month[s.key] > 0 && (
                <div key={s.key} title={`${t().earnings.ratings[s.key]}: ${month[s.key]}`} style={{ width: `${(month[s.key] / total) * 100}%`, background: s.color }} />
              ))}
            </div>
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-dim)' }}>
        {SEGMENTS.map(s => (
          <span key={s.key}>
            <span style={{ display: 'inline-block', width: 8, height: 8, background: s.color, borderRadius: 2, marginRight: 3, verticalAlign: 'middle' }} />
            {t().earnings.ratings[s.key]} {trends[0][s.key]}
          </span>
        ))}
      </div>
      <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0 }}>
        {t().earnings.scoreNote}
      </p>
    </div>
  );
}
