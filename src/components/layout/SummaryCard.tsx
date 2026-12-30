import type { PortfolioSnapshot } from '../../types';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { coloredSectors } from '../charts/sectorColors';
import { healthCheck, isCompany } from '../../engine/health';
import { useIndustries } from '../../hooks/useIndustries';
import { Section } from '../ui/Section';
import { sectorName, t, usd } from '../../i18n';

const fmtUsd = (n: number) => usd(n, { minimumFractionDigits: 2 });

const signed = (n: number, text: string) => (n >= 0 ? '+' : '') + text;

/** A dollar change with its percentage, or a dash when it isn't known. */
function Change({ label, value, pct, note }: { label: string; value: number | null; pct: number | null; note?: string }) {
  const color = value === null ? 'var(--text-dim)' : value >= 0 ? 'var(--gain)' : 'var(--loss)';
  return (
    <Stat label={label} value={value === null ? '—' : signed(value, fmtUsd(value))}>
      {pct !== null && <span style={{ color }}>{signed(pct, `${pct.toFixed(2)}%`)}</span>}
      {note && <span style={{ display: 'block', color: 'var(--text-dim)', fontWeight: 400 }}>{note}</span>}
    </Stat>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div>
      <dt style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{label}</dt>
      <dd style={{ margin: '2px 0 0', fontSize: '20px', fontWeight: 700, letterSpacing: '-0.01em' }}>
        {value}
        <span style={{ display: 'block', fontSize: '13px', fontWeight: 600, letterSpacing: 0 }}>{children}</span>
      </dd>
    </div>
  );
}

interface Props {
  snapshot: PortfolioSnapshot;
  selectedAccount: AccountFilter;
  finnhubKey: string | null;
  hasMarketData: boolean;
}

export function SummaryCard({ snapshot, selectedAccount, finnhubKey, hasMarketData }: Props) {
  const { positions } = snapshot;
  // The health check's grouping, so the two never disagree.
  const { industries } = useIndustries(positions.filter(isCompany).map(p => p.ticker), finnhubKey, hasMarketData);
  const sectors = coloredSectors(healthCheck(positions, positions, industries).sectorWeights);
  return (
    <Section id="summary" meta={selectedAccount === 'all' ? t().common.allAccounts : selectedAccount}>
      <div style={{ padding: '0 20px 20px' }}>
        <dl style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '16px 36px', margin: 0 }}>
          <div style={{ flex: '1 1 260px' }}>
            <dt style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{t().summary.total}</dt>
            <dd style={{ margin: 0, fontSize: 'clamp(32px, 4vw, 42px)', lineHeight: 1.15, fontWeight: 700, letterSpacing: '-0.03em' }}>{fmtUsd(snapshot.totalValue)}</dd>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 32px' }}>
            <Change label={t().common.today} value={snapshot.dayPnL} pct={snapshot.dayPnLPct}
              note={snapshot.dayPnL !== null && snapshot.dayWithoutQuote > 0 ? t().summary.excludesNoQuote(snapshot.dayWithoutQuote) : undefined} />
            <Stat label={t().summary.invested} value={snapshot.investedCost !== null ? fmtUsd(snapshot.investedCost) : '—'}>
              {snapshot.investedCost !== null && snapshot.investedWithoutCost > 0 && (
                <span style={{ display: 'block', color: 'var(--text-dim)', fontWeight: 400 }}>{t().summary.excludesNoCost(snapshot.investedWithoutCost)}</span>
              )}
              {snapshot.investedWithoutQuote > 0 && (
                <span style={{ display: 'block', color: 'var(--text-dim)', fontWeight: 400 }}>{t().summary.excludesNoQuote(snapshot.investedWithoutQuote)}</span>
              )}
            </Stat>
            <Change label={t().summary.returnOnInvested} value={snapshot.investedPnL} pct={snapshot.investedPnLPct} />
          </div>
        </dl>
        <div aria-hidden="true" style={{ display: 'flex', gap: '3px', height: '18px', margin: '18px 0 10px' }}>
          {sectors.map(s => <div key={s.sector} style={{ flex: `${s.weightPct} 0 4px`, borderRadius: '5px', background: s.color }} />)}
        </div>
        <ul aria-label={t().summary.sectorWeights} style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 18px', margin: 0, padding: 0, listStyle: 'none', fontSize: '13px' }}>
          {sectors.map(s => (
            <li key={s.sector} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: s.color }} />
              {sectorName(s.sector)} <span style={{ color: 'var(--text-dim)' }}>{s.weightPct.toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
