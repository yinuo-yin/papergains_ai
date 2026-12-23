import { useEffect, useState } from 'react';
import { snapshotGroups, type Metrics } from '../../engine/snapshot';
import { loadMetrics } from '../../services/company';
import { loadErrorMessage } from '../../services/earnings';

/** Mounted when a row is opened, so a ticker's figures are only fetched on demand. */
export function CompanySnapshot({ ticker, finnhubKey }: { ticker: string; finnhubKey: string | null }) {
  const [result, setResult] = useState<{ metrics?: Metrics; error?: string }>({});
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
    <div style={{ marginTop: '22px', whiteSpace: 'normal' }}>
      <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px' }}>Company snapshot</div>
      {result.metrics ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: '18px 28px' }}>
          {snapshotGroups(result.metrics).map(group => (
            <dl key={group.title} style={{ margin: 0 }}>
              <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginBottom: '4px' }}>{group.title}</div>
              {group.figures.map(f => (
                <div key={f.label} style={{ marginBottom: '8px' }}>
                  <dt style={{ fontSize: '13px' }}>{f.label}: <strong>{f.value ?? 'Not available'}</strong></dt>
                  <dd style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-dim)' }}>{f.explain}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      ) : result.error ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--loss)' }}>
          {result.error}
          <button onClick={() => { setResult({}); setAttempt(n => n + 1); }} className="btn btn-sm" style={{ marginLeft: '10px' }}>Retry</button>
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>Loading…</p>
      )}
    </div>
  );
}
