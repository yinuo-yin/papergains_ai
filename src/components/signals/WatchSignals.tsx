import type { PositionSignal, SignalConfig, WatchData } from '../../types';
import { SignalBadge } from './SignalsPanel';

interface Props {
  tickers: string[];
  data: Record<string, WatchData>;
  signals: Record<string, PositionSignal>;
  config: SignalConfig;
}

const quiet = (s: PositionSignal) => s.chase === 'ok' && s.drawdownState === 'normal';

/** Signals for tickers you watch but do not own. Read-only: no buckets or thesis, and never counted with holdings. */
export function WatchSignals({ tickers, data, signals, config }: Props) {
  const rows = tickers.filter(t => data[t]);
  if (rows.length === 0) return null;
  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        Watching · {rows.length} {rows.length === 1 ? 'ticker' : 'tickers'} · not part of your portfolio
      </div>
      {rows.map(t => {
        const sig = signals[t];
        return (
          <div key={t} style={{ padding: '10px 16px', borderBottom: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: 'var(--text-bright)' }}>{t}</span>
            <span style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '10px', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>Watching</span>
            {data[t].name && <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{data[t].name}</span>}
            <span className="num" style={{ marginLeft: 'auto', fontSize: '0.8rem' }}>${data[t].price.toFixed(2)}</span>
            {!sig ? <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Loading signal…</span>
              : quiet(sig) ? <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>No signal</span>
              : <SignalBadge sig={sig} config={config} />}
            {sig?.earningsDate && (
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                Earnings {sig.earningsDate}{sig.daysToEarnings !== null && ` (${sig.daysToEarnings}d)`}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
