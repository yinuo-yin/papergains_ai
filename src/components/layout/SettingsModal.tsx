import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { LanguageSwitch } from './LanguageSwitch';
import { useVaultController } from '../../vault/VaultContext';
import { t } from '../../i18n';

interface Props {
  username: string;
  onUsernameChange: (name: string) => void;
  onExport: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '16px 0', borderTop: '1px solid var(--border)' };
const NOTE: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };

export function SettingsModal({ username, onUsernameChange, onExport, onClearAll, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const sync = useVaultController().phase.kind;

  if (confirming) {
    return (
      <Modal title={t().settings.clearTitle} onClose={onClose}>
        <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text)' }}>
          {t().settings.clearWarning}
          {sync !== 'off' && ` ${sync === 'synced' ? t().settings.clearSynced : t().settings.clearBrowserOnly}`}
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button className="btn" autoFocus onClick={() => setConfirming(false)}>{t().common.cancel}</button>
          <button className="btn btn-danger" onClick={() => { onClearAll(); onClose(); }}>{t().settings.clearEverything}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t().settings.title} onClose={onClose}>
      <LanguageSwitch />

      <label htmlFor="portfolio-name" className="field-label">{t().settings.nameLabel}</label>
      <input id="portfolio-name" className="field" defaultValue={username} placeholder={t().settings.namePlaceholder} onChange={e => onUsernameChange(e.target.value)} style={{ marginBottom: '20px' }} />
      <div style={ROW}>
        <div style={{ flex: '1 1 200px' }}>
          <strong>{t().settings.exportTitle}</strong>
          <p style={NOTE}>{t().settings.exportNote}</p>
        </div>
        <button className="btn" onClick={onExport}>{t().common.export}</button>
      </div>
      <div style={{ ...ROW, paddingBottom: 0 }}>
        <div style={{ flex: '1 1 200px' }}>
          <strong>{t().settings.clearData}</strong>
          <p style={NOTE}>{t().settings.clearNote}</p>
        </div>
        <button className="btn" style={{ color: 'var(--loss)' }} onClick={() => setConfirming(true)}>{t().settings.clearData}</button>
      </div>
    </Modal>
  );
}
