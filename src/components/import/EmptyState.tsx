import { BrokerLinks } from './BrokerLinks';
import { RestoreFromCloudCard } from '../../vault/VaultModal';
import { useVaultController } from '../../vault/VaultContext';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { buddyAccess } from '../../engine/buddyChat';

interface Props {
  onImport: () => void;
  onManualEntry: () => void;
  onDemo: () => void;
  onProfile: () => void;
  profileFilled: boolean;
}

const DIM: React.CSSProperties = { margin: '4px 0 10px', fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 };

export function EmptyState({ onImport, onManualEntry, onDemo, onProfile, profileFilled }: Props) {
  const { phase } = useVaultController();
  const member = buddyAccess(phase.kind) === 'member';
  const setUp = phase.kind === 'synced';
  const narrow = useMediaQuery(NARROW);
  const addButtons = (
    <>
      <button onClick={onImport} className="btn btn-primary">{member ? 'Import screenshot or CSV' : 'Import from CSV'}</button>
      <button onClick={onManualEntry} className="btn">Add manually</button>
    </>
  );
  const demoTitle = 'Made-up holdings, stored only in this browser';

  return (
    <main className="empty-main" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <p style={{ margin: '0 0 28px', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em' }}>Paper Gains</p>
      <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 5vw, 40px)', lineHeight: 1.15, fontWeight: 700, textAlign: 'center', letterSpacing: '-0.03em' }}>
        {setUp ? "You're set up." : 'Your portfolio, at a glance.'}
      </h1>
      <p style={{ margin: '0 0 32px', maxWidth: '380px', fontSize: '15px', color: 'var(--text-dim)', textAlign: 'center', lineHeight: 1.6 }}>
        {setUp ? 'Three steps to get going.' : 'Import your positions to see value, weights, and sector concentration.'}
      </p>

      {setUp ? (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>1. Your profile (optional)</strong>
            <p style={DIM}>{profileFilled ? 'Filled in. You can change it any time.' : 'Your goals and limits, so the buddy and Ideas can fit you.'}</p>
            <button onClick={onProfile} className="btn">{profileFilled ? 'Edit profile' : 'Fill in profile'}</button>
          </li>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>2. Add holdings</strong>
            <p style={DIM}>A Robinhood screenshot, a Fidelity CSV, or type them in.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              {addButtons}
              <button onClick={onDemo} title={demoTitle} className="link-btn">or explore a demo</button>
            </div>
          </li>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>3. Ask the buddy or see Ideas</strong>
            <p style={{ ...DIM, marginBottom: 0 }}>Both open once you have holdings: Buddy at the top, Ideas under Analytics.</p>
          </li>
        </ol>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
          {addButtons}
          <button onClick={onDemo} title={demoTitle} className="btn">Explore a demo portfolio</button>
        </div>
      )}

      {narrow && <p style={{ ...DIM, textAlign: 'center' }}>The demo uses made-up holdings, stored only in this browser.</p>}

      <RestoreFromCloudCard />

      <div style={{ marginTop: '32px' }}><BrokerLinks /></div>
      <p style={{ margin: '20px 0 0', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
        Your data stays in this browser. Cloud copies are encrypted with a passphrase only you know.
      </p>
    </main>
  );
}
