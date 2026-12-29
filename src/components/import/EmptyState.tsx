import { BrokerLinks } from './BrokerLinks';
import { LanguageSwitch } from '../layout/LanguageSwitch';
import { RestoreFromCloudCard } from '../../vault/VaultModal';
import { useVaultController } from '../../vault/VaultContext';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { buddyAccess } from '../../engine/buddyChat';
import { t } from '../../i18n';

interface Props {
  onImport: () => void;
  onManualEntry: () => void;
  onDemo: () => void;
  onProfile: () => void;
  profileFilled: boolean;
  /** Set when a playground is saved, which no holdings would otherwise hide. */
  onPlayground?: () => void;
}

const DIM: React.CSSProperties = { margin: '4px 0 10px', fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 };

export function EmptyState({ onImport, onManualEntry, onDemo, onProfile, profileFilled, onPlayground }: Props) {
  const { phase } = useVaultController();
  const member = buddyAccess(phase.kind) === 'member';
  const setUp = phase.kind === 'synced';
  const narrow = useMediaQuery(NARROW);
  const addButtons = (
    <>
      <button onClick={onImport} className="btn btn-primary">{member ? t().empty.importAll : t().empty.importCsv}</button>
      <button onClick={onManualEntry} className="btn">{t().empty.addManually}</button>
    </>
  );
  const demoTitle = t().empty.demoTitle;

  return (
    <main className="empty-main" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <p style={{ margin: '0 0 28px', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em' }}>Paper Gains</p>
      <LanguageSwitch />
      <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 5vw, 40px)', lineHeight: 1.15, fontWeight: 700, textAlign: 'center', letterSpacing: '-0.03em' }}>
        {setUp ? t().empty.setUp : t().empty.headline}
      </h1>
      <p style={{ margin: '0 0 32px', maxWidth: '380px', fontSize: '15px', color: 'var(--text-dim)', textAlign: 'center', lineHeight: 1.6 }}>
        {setUp ? t().empty.threeSteps : t().empty.intro}
      </p>

      {setUp ? (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>{t().empty.step1}</strong>
            <p style={DIM}>{profileFilled ? t().empty.profileFilled : t().empty.profileWhy}</p>
            <button onClick={onProfile} className="btn">{profileFilled ? t().empty.editProfile : t().empty.fillProfile}</button>
          </li>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>{t().empty.step2}</strong>
            <p style={DIM}>{t().empty.step2Note}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              {addButtons}
              <button onClick={onDemo} title={demoTitle} className="link-btn">{t().empty.orDemo}</button>
            </div>
          </li>
          <li className="card" style={{ padding: '16px 20px' }}>
            <strong>{t().empty.step3}</strong>
            <p style={{ ...DIM, marginBottom: 0 }}>{t().empty.step3Note}</p>
          </li>
        </ol>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
          {addButtons}
          <button onClick={onDemo} title={demoTitle} className="btn">{t().empty.demo}</button>
        </div>
      )}

      {onPlayground && <button onClick={onPlayground} className="link-btn" style={{ marginTop: '16px' }}>{t().empty.playground}</button>}

      {narrow && <p style={{ ...DIM, textAlign: 'center' }}>{t().empty.demoNote}</p>}

      <RestoreFromCloudCard />

      <div style={{ marginTop: '32px' }}><BrokerLinks /></div>
      <p style={{ margin: '20px 0 0', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
        {t().empty.privacy}
      </p>
    </main>
  );
}
