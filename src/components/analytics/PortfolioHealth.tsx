import type { Position } from '../../types';
import { healthCheck, isCompany, LIMITS } from '../../engine/health';
import { useIndustries } from '../../hooks/useIndustries';
import { ConcentrationChart } from '../charts/ConcentrationChart';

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
          title="Largest single company"
          value={largest ? `${largest.name} · ${pct(largest.pct)}` : 'None'}
          meaning={largest ? 'How much of your money depends on one company.' : 'You hold no single companies here.'}
          limit={`${LIMITS.company}% or more`}
          flagged={largest?.flagged}
        />
        <Check
          title="Five largest companies"
          value={topFive ? pct(topFive.pct) : 'None'}
          meaning={topFive ? (topFive.count === 1 ? 'You hold only one company here.' : `Your ${topFive.count} largest companies together.`) : 'You hold no single companies here.'}
          limit={`${LIMITS.topFive}% or more`}
          flagged={topFive?.flagged}
        />
        <Check
          title="Largest sector"
          value={sector ? (sector.over.length ? sector.over : [sector.largest]).map(s => `${s.name} · ${pct(s.pct)}`).join(', ') : 'None'}
          meaning={sector ? 'Companies in one sector tend to rise and fall together.' : 'No company here has a known sector.'}
          limit={`${LIMITS.sector}% or more`}
          flagged={!!sector?.over.length}
        />
      </div>

      <h3 style={{ margin: '0 0 4px', fontSize: '13px' }}>Held in two or more accounts</h3>
      <p style={{ margin: '0 0 8px', fontSize: '12.5px', color: 'var(--text-dim)' }}>
        {overlaps.length ? 'For information: your real share is the accounts added together.' : 'Nothing is held in more than one account.'}
      </p>
      {overlaps.length > 0 && (
        <ul style={{ margin: '0 0 22px', paddingLeft: '18px', fontSize: '13px' }}>
          {overlaps.map(o => (
            <li key={o.ticker}><strong>{o.ticker}</strong> · {pct(o.pct)} across {o.accounts.join(', ')}</li>
          ))}
        </ul>
      )}

      <h3 style={{ margin: '14px 0 10px', fontSize: '13px' }}>Sectors</h3>
      {error && (
        <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--text-dim)' }}>
          {error} Some sectors come from the built-in list or show as Unknown.
          <button onClick={retry} className="btn btn-sm" style={{ marginLeft: '10px' }}>Retry</button>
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
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: '2px' }}>Flagged at {limit}</div>
      {flagged && <span className="chip" style={{ marginTop: '6px', background: 'var(--warn-dim)', color: 'var(--warn)' }}>⚠ Flagged</span>}
    </div>
  );
}
