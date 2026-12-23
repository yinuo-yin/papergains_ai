import type { Position, TickerEarnings } from '../../types';
import { localISODate } from '../../engine/earnings';
import { healthCheck, isCompany } from '../../engine/health';
import { standoutPoints } from '../../engine/standout';
import { cachedIndustries } from '../../services/company';
import { Section } from '../ui/Section';

interface Props {
  positions: Position[];
  allPositions: Position[];
  earnings: Record<string, TickerEarnings>;
  onOpenHealth: () => void;
  onOpenSnapshot: (ticker: string) => void;
}

/** Built from what is already cached, so it makes no calls of its own. */
export function StandOut({ positions, allPositions, earnings, onOpenHealth, onOpenSnapshot }: Props) {
  const industries = cachedIndustries(positions.filter(isCompany).map(p => p.ticker));
  const points = standoutPoints(healthCheck(positions, allPositions, industries), earnings, localISODate());

  return (
    <Section id="standout">
      {points.length === 0 ? (
        <p style={{ margin: 0, padding: '0 20px 16px', fontSize: '14px', color: 'var(--text-dim)' }}>Nothing stands out right now.</p>
      ) : (
        <ul style={{ margin: 0, padding: '0 20px 14px', listStyle: 'none' }}>
          {points.map(({ id, text, ticker }) => (
            <li key={id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '4px 12px', padding: '6px 0', borderTop: '1px solid var(--border-faint)', fontSize: '14px' }}>
              <span style={{ flex: '1 1 240px' }}>{text}</span>
              <button className="btn btn-sm" onClick={() => (ticker ? onOpenSnapshot(ticker) : onOpenHealth())}>
                {ticker ? `${ticker} snapshot` : 'Health check'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
