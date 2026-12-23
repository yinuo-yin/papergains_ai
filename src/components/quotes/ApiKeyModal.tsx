import { useState } from 'react';
import { Modal } from '../ui/Modal';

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
    <Modal title="Finnhub API key" maxWidth={460} onClose={onClose}>
        <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.6 }}>
          This copy of the site has no data key of its own. Finnhub's free tier gives real-time US stock quotes and earnings, no credit card required.
          Sign up at{' '}
          <a href="https://finnhub.io/dashboard" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
            finnhub.io/dashboard ↗
          </a>
          {' '}and copy your API key from the top of the page.
        </p>

        {/* Key stored only in your browser note */}
        <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
          Your key is stored only in your browser. It is sent only to Finnhub, along with ticker symbols.
        </div>

        {/* Input */}
        <label htmlFor="api-key" className="field-label">
          API key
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
            {show ? 'Hide' : 'Show'}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} className="btn">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!input.trim()}
            className="btn btn-primary"
          >
            Save key
          </button>
        </div>
    </Modal>
  );
}
