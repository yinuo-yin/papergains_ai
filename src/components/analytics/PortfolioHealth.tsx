import type { Position } from '../../types';
import { healthCheck, isCompany, LIMITS } from '../../engine/health';
import { useIndustries } from '../../hooks/useIndustries';
import { ConcentrationChart } from '../charts/ConcentrationChart';
import { sectorName, t } from '../../i18n';

interface Props {
  positions: Position[];
  allPositions: Position[];
  finnhubKey: string | null;
  hasMarketData: boolean;
}

const pct = (v: number) => `${v.toFixed(1)}%`;

export function PortfolioHealth({ positions, allPositions, finnhubKey, hasMarketData }: Props) {
  const { industries, error, retry } = useIndustries(
    positions.filter(isCompany).map(p => p.ticker), finnhubKey, hasMarketData,
  );
  const { largest, topFive, sector, sectorWeights, overlaps } = healthCheck(positions, allPositions, industries);

  return (
    <div style={{ padding: '4px 20px 20px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '18px 28px', marginBottom: '22px' }}>
        <Check
          title={t().health.largestCompany}
          value={largest ? `${largest.name} · ${pct(largest.pct)}` : t().common.none}
          meaning={largest ? 'How much of your money depends on one company.' : 'You hold no single companies here.'}
          limit={t().health.orMore(LIMITS.company)}
          flagged={largest?.flagged}
        />
        <Check
          title={t().health.fiveLargest}
          value={topFive ? pct(topFive.pct) : t().common.none}
          meaning={topFive ? (topFive.count === 1 ? 'You hold only one company here.' : `Your ${topFive.count} largest companies together.`) : 'You hold no single companies here.'}
          limit={t().health.orMore(LIMITS.topFive)}
          flagged={topFive?.flagged}
        />
        <Check
          title={t().health.largestSector}
          value={sector ? (sector.over.length ? sector.over : [sector.largest]).map(s => `${sectorName(s.name)} · ${pct(s.pct)}`).join(', ') : t().common.none}
          meaning={sector ? 'Companies in one sector tend to rise and fall together.' : 'No company here has a known sector.'}
          limit={t().health.orMore(LIMITS.sector)}
          flagged={!!sector?.over.length}
        />
      </div>

      <h3 style={{ margin: '0 0 4px', fontSize: '13px' }}>{t().health.overlapTitle}</h3>
      <p style={{ margin: '0 0 8px', fontSize: '12.5px', color: 'var(--text-dim)' }}>
        {overlaps.length ? t().health.overlapSome : t().health.overlapNone}
      </p>
      {overlaps.length > 0 && (
        <ul style={{ margin: '0 0 22px', paddingLeft: '18px', fontSize: '13px' }}>
          {overlaps.map(o => (
            <li key={o.ticker}><strong>{o.ticker}</strong> · {pct(o.pct)} {t().health.across(o.accounts.join(', '))}</li>
          ))}
        </ul>
      )}

      <h3 style={{ margin: '14px 0 10px', fontSize: '13px' }}>{t().health.sectors}</h3>
      {error && (
        <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--text-dim)' }}>
          {error} {t().health.sectorFallback}
          <button onClick={retry} className="btn btn-sm" style={{ marginLeft: '10px' }}>{t().common.retry}</button>
        </p>
      )}
      <ConcentrationChart sectorWeights={sectorWeights} />
    </div>
  );
}

function Check({ title, value, meaning, limit, flagged }: { title: string; value: string; meaning: string; limit: string; flagged?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{title}</div>
      <div style={{ fontSize: '18px', fontWeight: 700 }}>{value}</div>
      <div style={{ fontSize: '13px' }}>{meaning}</div>
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: '2px' }}>{t().health.flaggedAt(limit)}</div>
      {flagged && <span className="chip" style={{ marginTop: '6px', background: 'var(--warn-dim)', color: 'var(--warn)' }}>{t().health.flagged}</span>}
    </div>
  );
}
