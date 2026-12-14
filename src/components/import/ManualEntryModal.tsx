import { useEffect, useRef, useState } from 'react';
import type { AssetType, Holding } from '../../types';

interface Props {
  existingAccounts: string[];
  replaceAccount: (account: string, holdings: Holding[]) => void;
  onClose: () => void;
}

interface PendingHolding {
  uid: string;
  ticker: string;
  shares: number;
  costBasis?: number;
  assetType: AssetType;
}

// ── Styles ────────────────────────────────────────────────────────────────────

const INPUT: React.CSSProperties = {
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '7px 10px',
  fontSize: '0.82rem',
  color: 'var(--text-bright)',
  outline: 'none',
  fontFamily: 'var(--font-mono)',
  width: '100%',
  boxSizing: 'border-box',
};

const BTN_PRIMARY: React.CSSProperties = {
  background: 'var(--accent)',
  color: '#fff',
  border: 'none',
  borderRadius: '8px',
  padding: '10px 20px',
  fontSize: '0.875rem',
  fontWeight: 500,
  cursor: 'pointer',
  letterSpacing: '-0.01em',
};

const BTN_GHOST: React.CSSProperties = {
  background: 'transparent',
  color: 'var(--text-dim)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  padding: '10px 20px',
  fontSize: '0.875rem',
  cursor: 'pointer',
};

// ── Component ─────────────────────────────────────────────────────────────────

const DRAFT_KEY = 'pg:draft:manual-entry';

function loadDraft(): PendingHolding[] {
  try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '[]'); } catch { return []; }
}

export function ManualEntryModal({ existingAccounts, replaceAccount, onClose }: Props) {
  const [step, setStep]             = useState<'name' | 'holdings' | 'confirm-overwrite'>('name');
  const [accountName, setAccountName] = useState('');
  const [pending, setPendingRaw]    = useState<PendingHolding[]>(() => loadDraft());

  // Wrap setPending so every change is also written to sessionStorage
  function setPending(updater: PendingHolding[] | ((prev: PendingHolding[]) => PendingHolding[])) {
    setPendingRaw(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  }

  function clearDraft() { sessionStorage.removeItem(DRAFT_KEY); }

  // Quick-add row state
  const [ticker, setTicker]         = useState('');
  const [shares, setShares]         = useState('');
  const [cost, setCost]             = useState('');
  const [assetType, setAssetType]   = useState<AssetType>('stock');
  const [addError, setAddError]     = useState<string | null>(null);

  // Inline delete confirm
  const [confirmUid, setConfirmUid] = useState<string | null>(null);

  const tickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Auto-focus ticker input when holdings step is shown
  useEffect(() => {
    if (step === 'holdings') tickerRef.current?.focus();
  }, [step]);

  // ── Quick-add ───────────────────────────────────────────────────────────────

  function addHolding() {
    const t = ticker.trim().toUpperCase();
    const s = parseFloat(shares.replace(/[^0-9.]/g, ''));
    const c = cost.trim() ? parseFloat(cost.replace(/[^0-9.]/g, '')) : undefined;

    if (!t) { setAddError('Enter a ticker.'); return; }
    if (isNaN(s) || s <= 0) { setAddError('Shares must be > 0.'); return; }
    if (c !== undefined && (isNaN(c) || c < 0)) { setAddError('Invalid cost basis.'); return; }

    setAddError(null);
    setPending(prev => [...prev, {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ticker: t,
      shares: s,
      costBasis: c,
      assetType,
    }]);
    setTicker('');
    setShares('');
    setCost('');
    tickerRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent, next: 'shares' | 'cost' | 'add') {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (next === 'add') addHolding();
    else document.getElementById(`manual-${next}`)?.focus();
  }

  // ── Navigation ──────────────────────────────────────────────────────────────

  function handleNameNext() {
    const name = accountName.trim();
    if (!name) return;
    if (existingAccounts.includes(name)) {
      setStep('confirm-overwrite');
    } else {
      setStep('holdings');
    }
  }

  function handleConfirm() {
    const name = accountName.trim();
    const holdings: Holding[] = pending.map(p => ({
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ticker: p.ticker,
      shares: p.shares,
      costBasis: p.costBasis,
      // Cash is always $1/share; stocks default to costBasis until ↻ Refresh
      lastPrice: p.assetType === 'cash' ? 1 : (p.costBasis ?? 0),
      account: name,
      assetType: p.assetType,
    }));
    clearDraft();
    replaceAccount(name, holdings);
    onClose();
  }

  function handleClose() {
    clearDraft();
    onClose();
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}
      onClick={e => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '14px', width: '100%', maxWidth: '560px', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 16px 48px rgba(30,26,20,0.18)', position: 'relative' }}>

        <button onClick={handleClose} style={{ position: 'absolute', top: '16px', right: '16px', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', padding: '4px', lineHeight: 1 }}>×</button>

        {step === 'name' && <NameStep
          value={accountName}
          onChange={setAccountName}
          onNext={handleNameNext}
          onCancel={handleClose}
        />}

        {step === 'confirm-overwrite' && <OverwriteStep
          name={accountName.trim()}
          onConfirm={() => setStep('holdings')}
          onBack={() => setStep('name')}
        />}

        {step === 'holdings' && (
          <div style={{ padding: '32px' }}>
            <h2 style={{ margin: '0 0 2px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
              Add holdings
            </h2>
            <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)' }}>
              Adding to: <span style={{ color: 'var(--text-bright)', fontWeight: 500 }}>{accountName.trim()}</span>
            </p>

            {/* Quick-add row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto auto', gap: '8px', marginBottom: addError ? '6px' : '20px', alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: '0.62rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>Ticker</label>
                <input
                  ref={tickerRef}
                  id="manual-ticker"
                  value={ticker}
                  onChange={e => setTicker(e.target.value.toUpperCase())}
                  onKeyDown={e => handleKeyDown(e, 'shares')}
                  placeholder="AAPL"
                  style={INPUT}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.62rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>Shares</label>
                <input
                  id="manual-shares"
                  value={shares}
                  onChange={e => setShares(e.target.value)}
                  onKeyDown={e => handleKeyDown(e, 'cost')}
                  placeholder="10"
                  inputMode="decimal"
                  style={INPUT}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.62rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>Avg cost <span style={{ opacity: 0.5 }}>(opt.)</span></label>
                <input
                  id="manual-cost"
                  value={cost}
                  onChange={e => setCost(e.target.value)}
                  onKeyDown={e => handleKeyDown(e, 'add')}
                  placeholder="$150.00"
                  inputMode="decimal"
                  style={INPUT}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.62rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>Type</label>
                <select
                  value={assetType}
                  onChange={e => setAssetType(e.target.value as AssetType)}
                  style={{ ...INPUT, cursor: 'pointer' }}
                >
                  <option value="stock">Stock</option>
                  <option value="etf">ETF</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div style={{ paddingBottom: '1px' }}>
                <label style={{ fontSize: '0.62rem', color: 'transparent', display: 'block', marginBottom: '4px' }}>_</label>
                <button
                  onClick={addHolding}
                  style={{ ...BTN_PRIMARY, padding: '7px 16px', whiteSpace: 'nowrap' }}
                >
                  + Add
                </button>
              </div>
            </div>

            {addError && (
              <p style={{ margin: '0 0 16px', fontSize: '0.75rem', color: 'var(--loss)', fontFamily: 'var(--font-mono)' }}>
                {addError}
              </p>
            )}

            {/* Holdings list */}
            {pending.length > 0 ? (
              <div style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px' }}>
                {pending.map((p, i) => (
                  <div key={p.uid}>
                    {confirmUid === p.uid ? (
                      <div style={{ padding: '10px 16px', background: 'rgba(184,50,37,0.06)', borderBottom: i < pending.length - 1 ? '1px solid var(--border-faint)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--loss)' }}>Remove {p.ticker}?</span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => { setPending(prev => prev.filter(h => h.uid !== p.uid)); setConfirmUid(null); }} style={{ fontSize: '0.72rem', padding: '3px 10px', background: 'rgba(184,50,37,0.15)', border: '1px solid rgba(184,50,37,0.3)', borderRadius: '4px', color: 'var(--loss)', cursor: 'pointer' }}>Remove</button>
                          <button onClick={() => setConfirmUid(null)} style={{ fontSize: '0.72rem', padding: '3px 10px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text-dim)', cursor: 'pointer' }}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{ padding: '10px 16px', borderBottom: i < pending.length - 1 ? '1px solid var(--border-faint)' : 'none', display: 'grid', gridTemplateColumns: '1fr auto auto auto auto', alignItems: 'center', gap: '16px' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, fontSize: '0.85rem', color: 'var(--text-bright)' }}>{p.ticker}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-dim)' }}>{p.shares.toLocaleString()} shares</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-dim)' }}>{p.costBasis !== undefined ? `$${p.costBasis.toFixed(2)} avg` : 'no cost'}</span>
                        <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '3px', background: 'var(--bg-elevated)', color: 'var(--text-dim)', border: '1px solid var(--border)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{p.assetType}</span>
                        <button onClick={() => setConfirmUid(p.uid)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '0.9rem', cursor: 'pointer', padding: '2px 4px', lineHeight: 1 }} title="Remove">×</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.82rem', border: '1px dashed var(--border)', borderRadius: '8px', marginBottom: '20px' }}>
                No holdings yet — add one above.
              </div>
            )}

            <p style={{ margin: '0 0 4px', fontSize: '0.72rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              {pending.length} holding{pending.length !== 1 ? 's' : ''} · prices update after ↻ Refresh
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
              <button onClick={() => setStep('name')} style={BTN_GHOST}>← Back</button>
              <button
                onClick={handleConfirm}
                disabled={pending.length === 0}
                style={{ ...BTN_PRIMARY, opacity: pending.length > 0 ? 1 : 0.45, cursor: pending.length > 0 ? 'pointer' : 'not-allowed' }}
              >
                Add to portfolio →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Step: Name ────────────────────────────────────────────────────────────────

function NameStep({ value, onChange, onNext, onCancel }: {
  value: string;
  onChange: (v: string) => void;
  onNext: () => void;
  onCancel: () => void;
}) {
  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        Add account manually
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Give this account a name — you'll type in the holdings on the next step.
      </p>
      <label style={{ fontSize: '0.68rem', color: 'var(--text-dim)', letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
        Account name
      </label>
      <input
        autoFocus
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && value.trim()) onNext(); }}
        placeholder="e.g. Robinhood, WealthSimple, TD Ameritrade"
        style={{ ...INPUT, marginBottom: '28px', fontFamily: 'var(--font-body)' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onCancel} style={BTN_GHOST}>Cancel</button>
        <button
          onClick={onNext}
          disabled={!value.trim()}
          style={{ ...BTN_PRIMARY, opacity: value.trim() ? 1 : 0.45, cursor: value.trim() ? 'pointer' : 'not-allowed' }}
        >
          Next →
        </button>
      </div>
    </div>
  );
}

// ── Step: Confirm overwrite ───────────────────────────────────────────────────

function OverwriteStep({ name, onConfirm, onBack }: { name: string; onConfirm: () => void; onBack: () => void }) {
  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        Account already exists
      </h2>
      <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--loss-dim)', border: '1px solid rgba(184,50,37,0.2)', borderRadius: '8px' }}>
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text)', lineHeight: 1.5 }}>
          <strong>{name}</strong> already has holdings. Continuing will replace them with what you enter next.
        </p>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={BTN_GHOST}>← Back</button>
        <button onClick={onConfirm} style={{ ...BTN_PRIMARY, background: 'var(--loss)' }}>
          Replace existing →
        </button>
      </div>
    </div>
  );
}
