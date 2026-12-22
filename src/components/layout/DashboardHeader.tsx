import type { PortfolioSnapshot } from '../../types';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { HeaderSyncStatus } from '../../vault/VaultModal';
import { useVaultController } from '../../vault/VaultContext';
import { useNeedsSignIn } from '../../hooks/useHasMarketData';

interface Props {
  snapshot: PortfolioSnapshot;
  selectedAccount: AccountFilter;
  excludeCash: boolean;
  onToggleCash: () => void;
  onOpenChat: (opener: HTMLElement) => void;
  // Quote refresh
  quotesLoading: boolean;
  quotesError: string | null;
  quotesAsOf: number | null;
  hasApiKey: boolean;
  onRefresh: () => void;
  onOpenApiKey: () => void;
}

function fmtUsd(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
}

function fmtPct(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

function fmtQuoteTime(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  if (isToday) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
         ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

interface MetricProps {
  label: string;
  value: string;
  change?: string | null;
  positive?: boolean | null;
}

function Metric({ label, value, change, positive }: MetricProps) {
  const changeColor =
    positive === true  ? 'var(--gain)'  :
    positive === false ? 'var(--loss)'  : 'var(--text-dim)';

  return (
    <div className="flex flex-col gap-1">
      <span style={{ color: 'var(--text-dim)', fontSize: '0.65rem', letterSpacing: '0.08em' }} className="uppercase">
        {label}
      </span>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: 500, color: 'var(--text-bright)', letterSpacing: '-0.02em' }}>
        {value}
      </span>
      {change != null && (
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: changeColor }}>
          {change}
        </span>
      )}
    </div>
  );
}

export function DashboardHeader({ snapshot, selectedAccount, excludeCash, onToggleCash, onOpenChat, quotesLoading, quotesError, quotesAsOf, hasApiKey, onRefresh, onOpenApiKey }: Props) {
  const vault = useVaultController();
  const signInForPrices = useNeedsSignIn() && quotesAsOf === null;
  const title = selectedAccount === 'all' ? 'All Accounts' : selectedAccount;
  const dayChangePositive = snapshot.dayPnL === null ? null : snapshot.dayPnL >= 0;

  const todayDay = new Date().getDay(); // 0 = Sun, 6 = Sat
  const isWeekend = todayDay === 0 || todayDay === 6;
  const isStale = quotesAsOf !== null &&
    new Date(quotesAsOf).toDateString() !== new Date().toDateString();
  const showMarketClosed = isStale && isWeekend;
  const showStale = isStale && !isWeekend;

  return (
    <header style={{ borderBottom: '1px solid var(--border)' }} className="px-8 py-6">

      {/* Title row + controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.75rem', color: 'var(--text-dim)', letterSpacing: '0.05em', margin: 0 }}>
          {title}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>

          <HeaderSyncStatus />

          {/* Exclude-cash toggle */}
          <button
            onClick={onToggleCash}
            title={excludeCash ? 'Cash excluded — click to include' : 'Click to exclude cash'}
            style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.72rem', fontFamily: 'var(--font-mono)', padding: '4px 12px', borderRadius: '20px', border: `1px solid ${excludeCash ? 'var(--accent)' : 'var(--border)'}`, background: excludeCash ? 'var(--accent-dim)' : 'transparent', color: excludeCash ? 'var(--accent)' : 'var(--text-dim)', cursor: 'pointer', transition: 'all 0.15s' }}
          >
            <span style={{ display: 'inline-flex', width: '26px', height: '14px', borderRadius: '7px', background: excludeCash ? 'var(--accent)' : 'var(--border)', position: 'relative', flexShrink: 0, transition: 'background 0.15s' }}>
              <span style={{ position: 'absolute', top: '2px', left: excludeCash ? '14px' : '2px', width: '10px', height: '10px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }} />
            </span>
            {excludeCash ? 'Ex. cash' : 'Incl. cash'}
          </button>

          {/* Refresh quotes button */}
          <button
            onClick={hasApiKey ? onRefresh : onOpenApiKey}
            disabled={quotesLoading}
            title={hasApiKey ? 'Refresh live quotes' : 'Add Finnhub API key to enable live quotes'}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', fontFamily: 'var(--font-mono)', padding: '4px 12px', borderRadius: '20px', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-dim)', cursor: quotesLoading ? 'not-allowed' : 'pointer', opacity: quotesLoading ? 0.6 : 1, transition: 'color 0.15s' }}
            onMouseEnter={e => { if (!quotesLoading) (e.currentTarget as HTMLElement).style.color = 'var(--text)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-dim)'; }}
          >
            <span style={{ display: 'inline-block', animation: quotesLoading ? 'spin 1s linear infinite' : 'none' }}>↻</span>
            {quotesLoading ? 'Refreshing…' : hasApiKey ? 'Refresh' : 'Add quotes key'}
          </button>

          {/* Chat with the buddy */}
          <button
            onClick={e => onOpenChat(e.currentTarget)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 500, padding: '6px 14px', borderRadius: '20px', border: '1px solid var(--accent)', background: 'var(--accent)', color: '#fff', cursor: 'pointer', letterSpacing: '-0.01em', transition: 'opacity 0.15s' }}
            onMouseEnter={e => ((e.currentTarget as HTMLElement).style.opacity = '0.85')}
            onMouseLeave={e => ((e.currentTarget as HTMLElement).style.opacity = '1')}
          >
            Chat with the buddy →
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="flex gap-12 flex-wrap">
        <Metric label="Total Value" value={fmtUsd(snapshot.totalValue)} />
        <Metric
          label="Today"
          value={snapshot.dayPnL === null ? '—' : (snapshot.dayPnL >= 0 ? '+' : '') + fmtUsd(snapshot.dayPnL)}
          change={snapshot.dayPnLPct !== null ? fmtPct(snapshot.dayPnLPct) : null}
          positive={dayChangePositive}
        />
        <Metric
          label="Invested (ex. cash)"
          value={snapshot.investedCost !== null ? fmtUsd(snapshot.investedCost) : '—'}
        />
        <Metric
          label="Return on Invested"
          value={snapshot.investedPnL === null ? '—' : (snapshot.investedPnL >= 0 ? '+' : '') + fmtUsd(snapshot.investedPnL)}
          change={snapshot.investedPnLPct !== null ? fmtPct(snapshot.investedPnLPct) : null}
          positive={snapshot.investedPnL === null ? null : snapshot.investedPnL >= 0}
        />
      </div>

      {/* Quote status bar */}
      <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {quotesError && (
          <span style={{ fontSize: '0.68rem', color: 'var(--loss)', fontFamily: 'var(--font-mono)' }}>
            ⚠ {quotesError}
          </span>
        )}
        {!quotesError && quotesAsOf !== null && (
          <>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              Quotes as of {fmtQuoteTime(quotesAsOf)}
            </span>
            {showMarketClosed && (
              <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '3px', background: 'rgba(148,163,184,0.1)', color: 'var(--text-dim)', border: '1px solid var(--border)', fontFamily: 'var(--font-mono)' }}>
                market closed
              </span>
            )}
            {showStale && (
              <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '3px', background: 'rgba(245,158,11,0.12)', color: '#D97706', border: '1px solid rgba(245,158,11,0.25)', fontFamily: 'var(--font-mono)' }}>
                stale
              </span>
            )}
          </>
        )}
        {signInForPrices && (
          <button
            onClick={vault.phase.kind === 'signed-out' ? () => { void vault.signIn(); } : vault.showModal}
            style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline', textDecorationStyle: 'dotted' }}
          >
            Sign in for live prices
          </button>
        )}
        {!signInForPrices && !quotesError && quotesAsOf === null && !hasApiKey && (
          <button
            onClick={onOpenApiKey}
            style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline', textDecorationStyle: 'dotted' }}
          >
            Add Finnhub key for live prices
          </button>
        )}
      </div>

      {/* Spin keyframe — injected once */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </header>
  );
}
