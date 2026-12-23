import { BrokerLinks } from './BrokerLinks';
import { RestoreFromCloudCard } from '../../vault/VaultModal';

interface Props {
  onImport: () => void;
  onManualEntry: () => void;
  onDemo: () => void;
}

export function EmptyState({ onImport, onManualEntry, onDemo }: Props) {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <p style={{ margin: '0 0 28px', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em' }}>Paper Gains</p>
      <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 5vw, 40px)', lineHeight: 1.15, fontWeight: 700, textAlign: 'center', letterSpacing: '-0.03em' }}>
        Your portfolio, at a glance.
      </h1>
      <p style={{ margin: '0 0 32px', maxWidth: '380px', fontSize: '15px', color: 'var(--text-dim)', textAlign: 'center', lineHeight: 1.6 }}>
        Import your positions to see value, weights, and sector concentration.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
        <button onClick={onImport} title="Supports Fidelity positions CSV and papergains backup CSV" className="btn btn-primary">Import from CSV</button>
        <button onClick={onManualEntry} className="btn">Add manually</button>
        <button onClick={onDemo} title="Made-up holdings, stored only in this browser" className="btn">Explore a demo portfolio</button>
      </div>

      <RestoreFromCloudCard />

      <div style={{ marginTop: '32px' }}><BrokerLinks /></div>
      <p style={{ margin: '20px 0 0', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
        Your data stays in this browser. Cloud copies are encrypted with a passphrase only you know.
      </p>
    </main>
  );
}
