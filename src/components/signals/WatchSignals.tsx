import type { PositionSignal, SignalConfig, WatchData } from '../../types';
import { Section } from '../ui/Section';
import { SignalBadge } from './SignalsPanel';
import { t } from '../../i18n';

interface Props {
  tickers: string[];
  data: Record<string, WatchData>;
  signals: Record<string, PositionSignal>;
  config: SignalConfig;
}

const quiet = (s: PositionSignal) => s.chase === 'ok' && s.drawdownState === 'normal';

/** Signals for tickers you watch but do not own. Read-only: no buckets or thesis, and never counted with holdings. */
export function WatchSignals({ tickers, data, signals, config }: Props) {
  const rows = tickers.filter(s => data[s]);
  if (rows.length === 0) return null;
  return (
    <Section id="signals-watching" meta={t().earnings.watchingMeta(rows.length)}>
      {rows.map(ticker => {
        const sig = signals[ticker];
        return (
          <div key={ticker} style={{ padding: '12px 20px', borderTop: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 500, color: 'var(--text-bright)' }}>{ticker}</span>
            {data[ticker].name && <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{data[ticker].name}</span>}
            <span style={{ marginLeft: 'auto', fontSize: '14px' }}>${data[ticker].price.toFixed(2)}</span>
            {!sig ? <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{t().signals.loadingSignal}</span>
              : sig.referenceQuality === 'none' ? <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{t().signals.noHistoryShort}</span>
              : quiet(sig) ? <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{t().signals.noSignal}</span>
              : <SignalBadge sig={sig} config={config} />}
            {sig?.earningsDate && (
              <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                {t().signals.earningsOn(sig.earningsDate, sig.daysToEarnings)}
              </span>
            )}
          </div>
        );
      })}
    </Section>
  );
}
