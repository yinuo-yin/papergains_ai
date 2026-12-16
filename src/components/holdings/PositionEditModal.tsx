import { useEffect, useState } from 'react';
import type { Holding } from '../../types';

interface Props {
  // Pre-filled when opened from a row; null when opened from "+ Quick entry"
  initialTicker: string | null;
  initialAccount: string | null;
  accounts: string[];
  holdings: Holding[];
  onAddShares: (ticker: string, account: string, delta: number, price: number) => void;
  onDirectEdit: (ticker: string, account: string, patch: Partial<Holding>) => void;
  onClose: () => void;
}

type Mode = 'add-remove' | 'direct';

const INPUT: React.CSSProperties = {
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '8px 10px',
  fontSize: '0.85rem',
  color: 'var(--text-bright)',
  outline: 'none',
  fontFamily: 'var(--font-mono)',
  width: '100%',
  boxSizing: 'border-box',
};

const LABEL: React.CSSProperties = {
  fontSize: '0.65rem',
  color: 'var(--text-dim)',
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  display: 'block',
  marginBottom: '4px',
};

function fmt(n: number) {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function PositionEditModal({ initialTicker, initialAccount, accounts, holdings, onAddShares, onDirectEdit, onClose }: Props) {
  const [ticker, setTicker]   = useState(initialTicker ?? '');
  const [account, setAccount] = useState(initialAccount ?? accounts[0] ?? '');
  const [mode, setMode]       = useState<Mode>('add-remove');

  // Add/remove mode
  const [deltaInput, setDeltaInput] = useState('');
  const [priceInput, setPriceInput] = useState('');

  // Direct edit mode
  const [sharesInput, setSharesInput]   = useState('');
  const [costInput, setCostInput]       = useState('');
  const [priceDirectInput, setPriceDirectInput] = useState('');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Find the existing holding for this ticker + account (if any)
  const existing = holdings.find(
    h => h.ticker.toUpperCase() === ticker.trim().toUpperCase() && h.account === account,
  );

  // Find cash holding in same account for impact preview
  const cashHolding = holdings.find(h => h.assetType === 'cash' && h.account === account);

  // Pre-fill direct edit fields when ticker/account resolves to an existing holding
  const existingKey = existing ? `${existing.ticker}|${existing.account}` : '';
  const [prefilledKey, setPrefilledKey] = useState<string | null>(null);
  if (prefilledKey !== existingKey) {
    setPrefilledKey(existingKey);
    setSharesInput(existing ? String(existing.shares) : '');
    setCostInput(existing?.costBasis != null ? String(existing.costBasis) : '');
    setPriceDirectInput(existing?.lastPrice != null ? String(existing.lastPrice) : '');
  }

  // ── Live preview for add/remove mode ────────────────────────────────────────

  const delta    = parseFloat(deltaInput.replace(/[^0-9.-]/g, '')) || 0;
  const price    = parseFloat(priceInput.replace(/[^0-9.]/g, '')) || 0;
  const newShares = existing ? existing.shares + delta : Math.max(delta, 0);

  const newAvgCost = (() => {
    if (!existing) return delta > 0 && price > 0 ? price : null;
    if (delta > 0 && price > 0) {
      return ((existing.costBasis ?? 0) * existing.shares + price * delta) / newShares;
    }
    return existing.costBasis ?? null;
  })();

  const willDelete = existing && newShares <= 0;

  // ── Save handlers ────────────────────────────────────────────────────────────

  function handleSave() {
    const t = ticker.trim().toUpperCase();
    if (!t) { setError('Enter a ticker.'); return; }
    if (!account) { setError('Select an account.'); return; }

    if (mode === 'add-remove') {
      if (delta === 0) { setError('Enter a non-zero share change.'); return; }
      onAddShares(t, account, delta, price);
    } else {
      const newS = parseFloat(sharesInput.replace(/[^0-9.]/g, ''));
      if (isNaN(newS) || newS < 0) { setError('Invalid share count.'); return; }
      const patch: Partial<Holding> = { shares: newS };
      const c = parseFloat(costInput.replace(/[^0-9.]/g, ''));
      if (!isNaN(c) && costInput.trim()) patch.costBasis = c;
      const p = parseFloat(priceDirectInput.replace(/[^0-9.]/g, ''));
      if (!isNaN(p) && priceDirectInput.trim()) patch.lastPrice = p;
      if (newS === 0) { setError('Shares cannot be zero. Delete the holding instead.'); return; }
      onDirectEdit(t, account, patch);
    }
    onClose();
  }

  const isNew = !existing && ticker.trim();
  const title = initialTicker
    ? `Edit ${initialTicker}`
    : 'Add / update position';

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, padding: '24px' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '14px', width: '100%', maxWidth: '420px', padding: '28px', boxShadow: '0 16px 48px rgba(30,26,20,0.18)', position: 'relative' }}>

        <button onClick={onClose} style={{ position: 'absolute', top: '14px', right: '14px', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', padding: '4px', lineHeight: 1 }}>×</button>

        <h2 style={{ margin: '0 0 20px', fontSize: '1rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '24px' }}>
          {title}
        </h2>

        {/* Ticker + account — only editable when opened from + Quick entry */}
        {!initialTicker && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px' }}>
            <div>
              <label style={LABEL}>Ticker</label>
              <input
                autoFocus
                value={ticker}
                onChange={e => setTicker(e.target.value.toUpperCase())}
                placeholder="AAPL"
                style={INPUT}
              />
            </div>
            <div>
              <label style={LABEL}>Account</label>
              <select value={account} onChange={e => setAccount(e.target.value)} style={{ ...INPUT, cursor: 'pointer' }}>
                {accounts.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>
        )}

        {/* Existing position summary */}
        {existing && (
          <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', display: 'flex', gap: '20px', fontSize: '0.78rem', fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
            <span>Current: <span style={{ color: 'var(--text-bright)' }}>{existing.shares.toLocaleString()} shares</span></span>
            {existing.costBasis != null && <span>Avg cost: <span style={{ color: 'var(--text-bright)' }}>${fmt(existing.costBasis)}</span></span>}
          </div>
        )}
        {isNew && (
          <div style={{ marginBottom: '20px', padding: '8px 12px', background: 'var(--accent-dim)', border: '1px solid rgba(13,128,104,0.2)', borderRadius: '6px', fontSize: '0.75rem', color: 'var(--accent)' }}>
            New position — will be added to {account}
          </div>
        )}

        {/* Mode tabs */}
        <div style={{ display: 'flex', gap: 0, marginBottom: '20px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border)', width: 'fit-content' }}>
          {(['add-remove', 'direct'] as Mode[]).map((m, i) => (
            <button key={m} onClick={() => setMode(m)} style={{ padding: '6px 16px', fontSize: '0.78rem', fontWeight: mode === m ? 500 : 400, background: mode === m ? 'var(--accent)' : 'transparent', color: mode === m ? '#fff' : 'var(--text-dim)', border: 'none', borderRight: i === 0 ? '1px solid var(--border)' : 'none', cursor: 'pointer', transition: 'all 0.12s' }}>
              {m === 'add-remove' ? 'Add / Remove shares' : 'Direct edit'}
            </button>
          ))}
        </div>

        {/* Add/Remove mode */}
        {mode === 'add-remove' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div>
                <label style={LABEL}>Shares <span style={{ opacity: 0.6 }}>(+ buy / − sell)</span></label>
                <input
                  autoFocus={!!initialTicker}
                  value={deltaInput}
                  onChange={e => setDeltaInput(e.target.value)}
                  placeholder="+5 or -3"
                  inputMode="decimal"
                  style={INPUT}
                />
              </div>
              <div>
                <label style={LABEL}>Price per share <span style={{ opacity: 0.5 }}>(opt.)</span></label>
                <input
                  value={priceInput}
                  onChange={e => setPriceInput(e.target.value)}
                  placeholder="$180.00"
                  inputMode="decimal"
                  style={INPUT}
                />
              </div>
            </div>

            {/* Live preview */}
            {delta !== 0 && (
              <div style={{ marginBottom: '16px', padding: '10px 14px', background: willDelete ? 'rgba(184,50,37,0.08)' : 'var(--bg-elevated)', borderRadius: '6px', fontSize: '0.78rem', fontFamily: 'var(--font-mono)', display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                {willDelete ? (
                  <span style={{ color: 'var(--loss)' }}>⚠ This will remove {ticker.trim().toUpperCase()} from {account}</span>
                ) : (
                  <>
                    <span style={{ color: 'var(--text-dim)' }}>New total: <span style={{ color: 'var(--text-bright)' }}>{newShares.toLocaleString()} shares</span></span>
                    {newAvgCost != null && <span style={{ color: 'var(--text-dim)' }}>New avg cost: <span style={{ color: 'var(--text-bright)' }}>${fmt(newAvgCost)}</span></span>}
                    {cashHolding && price > 0 && (() => {
                      const cashChange = -(delta * price);
                      const newCash = cashHolding.shares + cashChange;
                      if (newCash < 0) return null;
                      const sign = cashChange >= 0 ? '+' : '';
                      return (
                        <span style={{ color: 'var(--text-dim)' }}>
                          Cash: <span style={{ color: cashChange < 0 ? 'var(--loss)' : 'var(--gain)' }}>
                            {sign}${Math.abs(cashChange).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                          </span>
                          <span style={{ opacity: 0.6 }}> → ${newCash.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                        </span>
                      );
                    })()}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* Direct edit mode */}
        {mode === 'direct' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '16px' }}>
            <div>
              <label style={LABEL}>Total shares</label>
              <input value={sharesInput} onChange={e => setSharesInput(e.target.value)} placeholder="10" inputMode="decimal" style={INPUT} />
            </div>
            <div>
              <label style={LABEL}>Avg cost <span style={{ opacity: 0.5 }}>(opt.)</span></label>
              <input value={costInput} onChange={e => setCostInput(e.target.value)} placeholder="$150" inputMode="decimal" style={INPUT} />
            </div>
            <div>
              <label style={LABEL}>Last price <span style={{ opacity: 0.5 }}>(opt.)</span></label>
              <input value={priceDirectInput} onChange={e => setPriceDirectInput(e.target.value)} placeholder="$180" inputMode="decimal" style={INPUT} />
            </div>
          </div>
        )}

        {error && (
          <p style={{ margin: '0 0 12px', fontSize: '0.75rem', color: 'var(--loss)', fontFamily: 'var(--font-mono)' }}>{error}</p>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
          <button onClick={onClose} style={{ background: 'transparent', color: 'var(--text-dim)', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 18px', fontSize: '0.875rem', cursor: 'pointer' }}>
            Cancel
          </button>
          <button
            onClick={handleSave}
            style={{ background: willDelete ? 'var(--loss)' : 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', padding: '9px 18px', fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer', letterSpacing: '-0.01em' }}
          >
            {willDelete ? 'Remove position' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
