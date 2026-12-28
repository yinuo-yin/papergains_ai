import { GRADE_FIGURES, type FigureName, type GradeName, type Scorecard as Card } from '../../../api/_score';
import { t } from '../../i18n';

const TIMES = new Set<FigureName>(['debtToEquity', 'interestCover', 'pe', 'ps']);
const DIM: React.CSSProperties = { fontSize: '12.5px', color: 'var(--text-dim)' };

/** A figure as printed, a word for why there is none, or null to leave it out. */
function shown(card: Card, name: FigureName): string | null {
  const words = t().ideas.scorecard;
  if (name === 'pe' && card.loss) return words.loss;
  if ((name === 'roe' || name === 'debtToEquity') && card.negativeEquity) return words.negativeEquity;
  const value = card.figures[name];
  return value === undefined ? null : `${value.toFixed(1)}${TIMES.has(name) ? '×' : '%'}`;
}

export function Scorecard({ card, sector }: { card: Card; sector: string }) {
  const words = t().ideas.scorecard;
  return (
    <div style={{ marginTop: '12px' }}>
      <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>{words.title}</div>
      {card.peers !== undefined && <div style={{ ...DIM, marginBottom: '6px' }}>{words.peers(card.peers)}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(190px, 100%), 1fr))', gap: '12px 16px' }}>
        {(Object.keys(GRADE_FIGURES) as GradeName[]).map(grade => {
          const step = card.grades[grade];
          const bank = grade === 'debt' && sector === 'Financials';
          return (
            <div key={grade}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span>{words.grades[grade]}</span>
                <span aria-hidden="true" style={{ display: 'inline-flex', gap: '2px' }}>
                  {[1, 2, 3, 4].map(n => (
                    <span key={n} style={{ width: '10px', height: '8px', borderRadius: '2px', background: step && n <= step ? 'var(--accent)' : 'var(--border)' }} />
                  ))}
                </span>
                <strong>{step ? words.steps[step - 1] : bank ? words.notGraded : words.noData}</strong>
              </div>
              {bank && <div style={DIM}>{words.bankDebt}</div>}
              {step && <div style={DIM}>{words.meaning[grade][step - 1]}</div>}
              <ul style={{ ...DIM, margin: '2px 0 0', padding: 0, listStyle: 'none' }}>
                {!bank && GRADE_FIGURES[grade].map(name => {
                  const value = shown(card, name);
                  return value && <li key={name}>{words.figures[name]}: <strong>{value}</strong></li>;
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
