import type { SectorWeight } from '../../types';
import { coloredSectors } from './sectorColors';
import { sectorName, t } from '../../i18n';

export function ConcentrationChart({ sectorWeights }: { sectorWeights: SectorWeight[] }) {
  if (sectorWeights.length === 0) return <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>{t().health.noData}</p>;
  return (
    <ul aria-label={t().health.concentration} style={{ display: 'grid', gap: '12px', margin: 0, padding: 0, listStyle: 'none' }}>
      {coloredSectors(sectorWeights).map(s => (
        <li key={s.sector} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 150px) 1fr 52px', alignItems: 'center', gap: '12px', fontSize: '14px' }}>
          <span>{sectorName(s.sector)}</span>
          <span style={{ height: '14px', borderRadius: '5px', background: 'var(--bg-elevated)' }}>
            <span style={{ display: 'block', height: '100%', width: `${s.weightPct}%`, borderRadius: '5px', background: s.color }} />
          </span>
          <strong style={{ textAlign: 'right' }}>{s.weightPct.toFixed(1)}%</strong>
        </li>
      ))}
    </ul>
  );
}
