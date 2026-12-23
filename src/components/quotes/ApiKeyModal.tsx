import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

interface Props {
  currentKey: string | null;
  onSave: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyModal({ currentKey, onSave, onClose }: Props) {
  const [input, setInput] = useState(currentKey ?? '');
  const [show, setShow]   = useState(false);

  function handleSave() {
    onSave(input.trim());
    onClose();
  }

  return (
    <Modal title={t().apiKey.title} maxWidth={460} onClose={onClose}>
        <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.6 }}>
          {t().apiKey.intro}{' '}
          <a href="https://finnhub.io/dashboard" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
            finnhub.io/dashboard ↗
          </a>
          {' '}{t().apiKey.introAfter}
        </p>

        {/* Key stored only in your browser note */}
        <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
          {t().apiKey.stored}
        </div>

        {/* Input */}
        <label htmlFor="api-key" className="field-label">
          {t().apiKey.label}
        </label>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
          <input
            type={show ? 'text' : 'password'}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && input.trim()) handleSave(); }}
            placeholder="xxxxxxxxxxxxxxxxxxxxxxxx"
            autoFocus
            id="api-key"
            className="field"
          />
          <button
            onClick={() => setShow(v => !v)}
            className="btn btn-sm"
          >
            {show ? t().apiKey.hide : t().apiKey.show}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} className="btn">
            {t().common.cancel}
          </button>
          <button
            onClick={handleSave}
            disabled={!input.trim()}
            className="btn btn-primary"
          >
            {t().apiKey.save}
          </button>
        </div>
    </Modal>
  );
}
