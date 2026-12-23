import type { PositionSignal, SignalConfig, WatchData } from '../../types';
import { Section } from '../ui/Section';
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
    <Section id="signals-watching" meta={`${rows.length} ${rows.length === 1 ? 'ticker' : 'tickers'} · not part of your portfolio`}>
      {rows.map(t => {
        const sig = signals[t];
        return (
          <div key={t} style={{ padding: '12px 20px', borderTop: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 500, color: 'var(--text-bright)' }}>{t}</span>
            {data[t].name && <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{data[t].name}</span>}
            <span style={{ marginLeft: 'auto', fontSize: '14px' }}>${data[t].price.toFixed(2)}</span>
            {!sig ? <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>Loading signal…</span>
              : quiet(sig) ? <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>No signal</span>
              : <SignalBadge sig={sig} config={config} />}
            {sig?.earningsDate && (
              <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                Earnings {sig.earningsDate}{sig.daysToEarnings !== null && ` (${sig.daysToEarnings}d)`}
              </span>
            )}
          </div>
        );
      })}
    </Section>
  );
}
