import { useEffect, useState } from 'react';

interface Props {
  currentKey: string | null;
  onSave: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyModal({ currentKey, onSave, onClose }: Props) {
  const [input, setInput] = useState(currentKey ?? '');
  const [show, setShow]   = useState(false);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  function handleSave() {
    onSave(input.trim());
    onClose();
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '14px', width: '100%', maxWidth: '460px', padding: '32px', boxShadow: '0 16px 48px rgba(30,26,20,0.18)', position: 'relative' }}>

        <button onClick={onClose} style={{ position: 'absolute', top: '16px', right: '16px', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', padding: '4px', lineHeight: 1 }}>×</button>

        <h2 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em' }}>
          Finnhub API Key
        </h2>
        <p style={{ margin: '0 0 20px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.6 }}>
          This copy of the site has no data key of its own. Finnhub's free tier gives real-time US stock quotes and earnings, no credit card required.
          Sign up at{' '}
          <a href="https://finnhub.io/dashboard" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
            finnhub.io/dashboard ↗
          </a>
          {' '}and copy your API key from the top of the page.
        </p>

        {/* Key stored only in your browser note */}
        <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '0.75rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
          Your key is stored only in your browser. It is sent only to Finnhub, along with ticker symbols.
        </div>

        {/* Input */}
        <label style={{ fontSize: '0.68rem', color: 'var(--text-dim)', letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
          API Key
        </label>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
          <input
            type={show ? 'text' : 'password'}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && input.trim()) handleSave(); }}
            placeholder="xxxxxxxxxxxxxxxxxxxxxxxx"
            autoFocus
            style={{ flex: 1, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 12px', fontSize: '0.82rem', color: 'var(--text-bright)', outline: 'none', fontFamily: 'var(--font-mono)' }}
          />
          <button
            onClick={() => setShow(v => !v)}
            style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 12px', fontSize: '0.75rem', color: 'var(--text-dim)', cursor: 'pointer' }}
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} style={{ background: 'transparent', color: 'var(--text-dim)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px 20px', fontSize: '0.875rem', cursor: 'pointer' }}>
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!input.trim()}
            style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 20px', fontSize: '0.875rem', fontWeight: 500, cursor: input.trim() ? 'pointer' : 'not-allowed', opacity: input.trim() ? 1 : 0.45, letterSpacing: '-0.01em' }}
          >
            Save key
          </button>
        </div>
      </div>
    </div>
  );
}
