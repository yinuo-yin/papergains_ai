import { useEffect, useState } from 'react';
import { snapshotGroups, type Metrics } from '../../engine/snapshot';
import { loadMetrics } from '../../services/company';
import { loadErrorMessage } from '../../services/earnings';
import { t, type Text } from '../../i18n';

/** Mounted when a row is opened, so a ticker's figures are only fetched on demand. */
export function CompanySnapshot({ ticker, finnhubKey, compact }: { ticker: string; finnhubKey: string | null; compact?: boolean }) {
  const [result, setResult] = useState<{ metrics?: Metrics; error?: Text }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    loadMetrics(ticker, finnhubKey).then(
      metrics => { if (live) setResult({ metrics }); },
      err => { if (live) setResult({ error: loadErrorMessage(err) }); },
    );
    return () => { live = false; };
  }, [ticker, finnhubKey, attempt]);

  return (
    <div style={{ marginTop: compact ? '10px' : '22px', whiteSpace: 'normal' }}>
      {!compact && <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px' }}>{t().earnings.companySnapshot}</div>}
      {result.metrics ? (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(${compact ? 200 : 240}px, 100%), 1fr))`, gap: compact ? '8px 16px' : '18px 28px' }}>
          {snapshotGroups(result.metrics).map(group => (
            <dl key={group.title} style={{ margin: 0 }}>
              <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginBottom: '4px' }}>{group.title}</div>
              {group.figures.map(f => (
                <div key={f.label} style={{ marginBottom: compact ? '2px' : '8px' }}>
                  <dt style={{ fontSize: '13px' }}>{f.label}: <strong>{f.value ?? t().common.notAvailable}</strong></dt>
                  {!compact && <dd style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-dim)' }}>{f.explain}</dd>}
                </div>
              ))}
            </dl>
          ))}
        </div>
      ) : result.error ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--loss)' }}>
          {result.error()}
          <button onClick={() => { setResult({}); setAttempt(n => n + 1); }} className="btn btn-sm" style={{ marginLeft: '10px' }}>{t().common.retry}</button>
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>{t().common.loading}</p>
      )}
    </div>
  );
}
