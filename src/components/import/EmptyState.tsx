import { BrokerLinks } from './BrokerLinks';
import { RestoreFromCloudCard } from '../../vault/VaultModal';

interface Props {
  onImport: () => void;
  onManualEntry: () => void;
  onDemo: () => void;
}

export function EmptyState({ onImport, onManualEntry, onDemo }: Props) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)',
        padding: '40px 24px',
      }}
    >
      {/* Wordmark */}
      <div style={{ marginBottom: '32px' }}>
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '2rem',
            fontWeight: 500,
            letterSpacing: '-0.03em',
            color: 'var(--text-bright)',
          }}
        >
          paper<span style={{ color: 'var(--accent)' }}>gains</span>
        </span>
      </div>

      {/* Copy */}
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.5rem',
          fontWeight: 400,
          color: 'var(--text-bright)',
          margin: '0 0 8px',
          textAlign: 'center',
          letterSpacing: '-0.02em',
        }}
      >
        Your portfolio, at a glance.
      </h1>
      <p
        style={{
          fontSize: '0.9rem',
          color: 'var(--text-dim)',
          margin: '0 0 40px',
          textAlign: 'center',
          maxWidth: '320px',
          lineHeight: 1.6,
        }}
      >
        Import your positions to see value, weights, and sector concentration.
      </p>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <button
          onClick={onImport}
          title="Supports Fidelity positions CSV and papergains backup CSV"
          style={{
            background: 'var(--accent)',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            padding: '11px 22px',
            fontSize: '0.875rem',
            fontWeight: 500,
            cursor: 'pointer',
            letterSpacing: '-0.01em',
            transition: 'opacity 0.15s',
          }}
          onMouseEnter={e => ((e.target as HTMLElement).style.opacity = '0.88')}
          onMouseLeave={e => ((e.target as HTMLElement).style.opacity = '1')}
        >
          Import from CSV
        </button>

        <button
          onClick={onManualEntry}
          style={{
            background: 'transparent',
            color: 'var(--text-dim)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            padding: '11px 22px',
            fontSize: '0.875rem',
            cursor: 'pointer',
            letterSpacing: '-0.01em',
            transition: 'color 0.15s, border-color 0.15s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--text-dim)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-dim)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; }}
        >
          Add manually
        </button>

        <button
          onClick={onDemo}
          title="Made-up holdings, stored only in this browser"
          style={{
            background: 'transparent',
            color: 'var(--accent)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            padding: '11px 22px',
            fontSize: '0.875rem',
            cursor: 'pointer',
            letterSpacing: '-0.01em',
          }}
        >
          Explore a demo portfolio
        </button>
      </div>

      <RestoreFromCloudCard />

      <div style={{ marginTop: '32px' }}>
        <BrokerLinks />
      </div>

      <p
        style={{
          marginTop: '24px',
          fontSize: '0.72rem',
          color: 'var(--text-dim)',
          fontFamily: 'var(--font-mono)',
          opacity: 0.6,
        }}
      >
        Your data stays in this browser. Cloud copies are encrypted with a passphrase only you know.
      </p>
    </div>
  );
}
