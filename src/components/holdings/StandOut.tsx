import type { Position, TickerEarnings } from '../../types';
import { localISODate } from '../../engine/earnings';
import { healthCheck, isCompany } from '../../engine/health';
import { standoutPoints } from '../../engine/standout';
import { cachedIndustries } from '../../services/company';
import { Section } from '../ui/Section';
import { t } from '../../i18n';

interface Props {
  positions: Position[];
  allPositions: Position[];
  earnings: Record<string, TickerEarnings>;
  onOpenHealth: () => void;
  onOpenSnapshot: (ticker: string) => void;
  /** Share of all accounts, whatever the page is filtered to. */
  cashPct: number;
  onOpenIdeas: () => void;
}

/** Built from what is already cached, so it makes no calls of its own. */
export function StandOut({ positions, allPositions, earnings, onOpenHealth, onOpenSnapshot, cashPct, onOpenIdeas }: Props) {
  const industries = cachedIndustries(positions.filter(isCompany).map(p => p.ticker));
  const points = standoutPoints(healthCheck(positions, allPositions, industries), earnings, localISODate(), cashPct);

  return (
    <Section id="standout">
      {points.length === 0 ? (
        <p style={{ margin: 0, padding: '0 20px 16px', fontSize: '14px', color: 'var(--text-dim)' }}>{t().standout.nothing}</p>
      ) : (
        <ul style={{ margin: 0, padding: '0 20px 14px', listStyle: 'none' }}>
          {points.map(({ id, text, ticker, ideas }) => (
            <li key={id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '4px 12px', padding: '6px 0', borderTop: '1px solid var(--border-faint)', fontSize: '14px' }}>
              <span style={{ flex: '1 1 240px' }}>{text}</span>
              <button className="btn btn-sm" onClick={ticker ? () => onOpenSnapshot(ticker) : ideas ? onOpenIdeas : onOpenHealth}>
                {ticker ? t().standout.snapshot(ticker) : ideas ? t().standout.seeIdeas : t().standout.healthCheck}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
