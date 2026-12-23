import { useState } from 'react';
import { Modal } from '../ui/Modal';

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

  if (confirming) {
    return (
      <Modal title="Clear all portfolio data?" onClose={onClose}>
        <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text)' }}>
          This permanently removes all holdings across all accounts and cached quotes. Your investment profile is kept. This cannot be undone.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button className="btn" autoFocus onClick={() => setConfirming(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => { onClearAll(); onClose(); }}>Clear everything</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Settings" onClose={onClose}>
      <label htmlFor="portfolio-name" className="field-label">Name shown in the menu</label>
      <input id="portfolio-name" className="field" defaultValue={username} placeholder="My Portfolio" onChange={e => onUsernameChange(e.target.value)} style={{ marginBottom: '20px' }} />
      <div style={ROW}>
        <div style={{ flex: '1 1 200px' }}>
          <strong>Export data</strong>
          <p style={NOTE}>All holdings as a plain CSV file.</p>
        </div>
        <button className="btn" onClick={onExport}>Export</button>
      </div>
      <div style={{ ...ROW, paddingBottom: 0 }}>
        <div style={{ flex: '1 1 200px' }}>
          <strong>Clear all data</strong>
          <p style={NOTE}>Removes every holding. You are asked to confirm first.</p>
        </div>
        <button className="btn" style={{ color: 'var(--loss)' }} onClick={() => setConfirming(true)}>Clear all data</button>
      </div>
    </Modal>
  );
}
