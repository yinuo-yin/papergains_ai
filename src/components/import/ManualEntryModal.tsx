import { useEffect, useRef, useState } from 'react';
import type { AssetType, Holding } from '../../types';
import { Modal } from '../ui/Modal';
import { parseAmount } from '../../engine/number';
import { assetTypeName, locale, t } from '../../i18n';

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

  // Auto-focus ticker input when holdings step is shown
  useEffect(() => {
    if (step === 'holdings') tickerRef.current?.focus();
  }, [step]);

  // ── Quick-add ───────────────────────────────────────────────────────────────

  function addHolding() {
    const symbol = isCash ? 'CASH' : ticker.trim().toUpperCase();
    const s = parseAmount(shares);
    const c = !isCash && cost.trim() ? parseAmount(cost) : undefined;

    if (!symbol) { setAddError(t().errors.enterTicker); return; }
    if (s === null || s <= 0) { setAddError(isCash ? t().manual.enterAmount : t().manual.positiveShares); return; }
    if (c === null) { setAddError(t().manual.badCost); return; }

    setAddError(null);
    setPending(prev => [...prev, {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ticker: symbol,
      shares: s,
      costBasis: c,
      assetType,
    }]);
    setTicker('');
    setShares('');
    setCost('');
    tickerRef.current?.focus();
  }

  const isCash = assetType === 'cash';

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
      // Cash is always $1/share; others start at cost until prices load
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
    <Modal title={t().manual.titles[step]} maxWidth={580} onClose={handleClose} unsaved={pending.length > 0}>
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
          <div>
            <p style={{ margin: '0 0 24px', fontSize: '14px', color: 'var(--text-dim)' }}>
              {t().manual.addingTo} <span style={{ color: 'var(--text-bright)', fontWeight: 500 }}>{accountName.trim()}</span>
            </p>

            {/* Quick-add row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: '8px', marginBottom: addError ? '6px' : '20px', alignItems: 'end' }}>
              {!isCash && <div>
                <label htmlFor="manual-ticker" className="field-label">{t().common.ticker}</label>
                <input
                  ref={tickerRef}
                  id="manual-ticker"
                  value={ticker}
                  onChange={e => setTicker(e.target.value.toUpperCase())}
                  onKeyDown={e => handleKeyDown(e, 'shares')}
                  placeholder="AAPL"
                  className="field"
                />
              </div>}
              <div>
                <label htmlFor="manual-shares" className="field-label">{isCash ? t().manual.amount : t().common.shares}</label>
                <input
                  id="manual-shares"
                  value={shares}
                  onChange={e => setShares(e.target.value)}
                  onKeyDown={e => handleKeyDown(e, isCash ? 'add' : 'cost')}
                  placeholder={isCash ? '1000' : '10'}
                  inputMode="decimal"
                  className="field"
                />
              </div>
              {!isCash && <div>
                <label htmlFor="manual-cost" className="field-label">{t().manual.avgCost} <span style={{ opacity: 0.5 }}>{t().manual.opt}</span></label>
                <input
                  id="manual-cost"
                  value={cost}
                  onChange={e => setCost(e.target.value)}
                  onKeyDown={e => handleKeyDown(e, 'add')}
                  placeholder="$150.00"
                  inputMode="decimal"
                  className="field"
                />
              </div>}
              <div>
                <label htmlFor="manual-type" className="field-label">{t().manual.type}</label>
                <select
                  id="manual-type"
                  value={assetType}
                  onChange={e => setAssetType(e.target.value as AssetType)}
                  className="field" style={{ cursor: 'pointer' }}
                >
                  <option value="stock">{t().assetTypes.stock}</option>
                  <option value="etf">ETF</option>
                  <option value="cash">{t().assetTypes.cash}</option>
                </select>
              </div>
                <button
                  onClick={addHolding}
                  className="btn btn-primary"
                >
                  {t().manual.add}
                </button>
            </div>

            {addError && (
              <p style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--loss)' }}>
                {addError}
              </p>
            )}

            {/* Holdings list */}
            {pending.length > 0 ? (
              <div style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px' }}>
                {pending.map((p, i) => (
                  <div key={p.uid}>
                    {confirmUid === p.uid ? (
                      <div style={{ padding: '10px 16px', background: 'var(--loss-dim)', borderBottom: i < pending.length - 1 ? '1px solid var(--border-faint)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <span style={{ fontSize: '13px', color: 'var(--loss)' }}>{t().manual.removeAsk(p.ticker)}</span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => { setPending(prev => prev.filter(h => h.uid !== p.uid)); setConfirmUid(null); }} className="btn btn-sm">{t().common.remove}</button>
                          <button onClick={() => setConfirmUid(null)} className="btn btn-sm">{t().common.cancel}</button>
                        </div>
                      </div>
                    ) : (
                      <div className="manual-row"
                        style={{ padding: '10px 16px', borderBottom: i < pending.length - 1 ? '1px solid var(--border-faint)' : 'none', display: 'grid', gridTemplateColumns: '1fr auto auto auto auto', alignItems: 'center', gap: '16px' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <span style={{ fontWeight: 500, fontSize: '14px', color: 'var(--text-bright)' }}>{p.ticker}</span>
                        <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{p.assetType === 'cash' ? `$${p.shares.toLocaleString(locale())}` : t().holdings.sharesCount(p.shares, p.shares.toLocaleString(locale()))}</span>
                        <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{p.costBasis !== undefined ? t().manual.avg(`$${p.costBasis.toFixed(2)}`) : p.assetType === 'cash' ? '' : t().manual.noCost}</span>
                        <span style={{ fontSize: '12px', padding: '1px 6px', borderRadius: '3px', background: 'var(--bg-elevated)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>{assetTypeName(p.assetType)}</span>
                        <button onClick={() => setConfirmUid(p.uid)} className="icon-btn" aria-label={t().manual.removeTicker(p.ticker)}>×</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '14px', border: '1px dashed var(--border)', borderRadius: '8px', marginBottom: '20px' }}>
                {t().manual.nothing}
              </div>
            )}

            <p style={{ margin: '0 0 4px', fontSize: '13px', color: 'var(--text-dim)' }}>
              {t().manual.count(pending.length)}
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
              <button onClick={() => setStep('name')} className="btn">{t().importing.back}</button>
              <button
                onClick={handleConfirm}
                disabled={pending.length === 0}
                className="btn btn-primary"
              >
                {t().manual.addToPortfolio}
              </button>
            </div>
          </div>
        )}
    </Modal>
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
    <div>
      <p style={{ margin: '0 0 24px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().manual.nameNote}
      </p>
      <label htmlFor="manual-account" className="field-label">
        {t().common.accountName}
      </label>
      <input
        id="manual-account"
        autoFocus
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && value.trim()) onNext(); }}
        placeholder={t().manual.namePlaceholder}
        className="field" style={{ marginBottom: '28px' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onCancel} className="btn">{t().common.cancel}</button>
        <button
          onClick={onNext}
          disabled={!value.trim()}
          className="btn btn-primary"
        >
          {t().manual.next}
        </button>
      </div>
    </div>
  );
}

// ── Step: Confirm overwrite ───────────────────────────────────────────────────

function OverwriteStep({ name, onConfirm, onBack }: { name: string; onConfirm: () => void; onBack: () => void }) {
  return (
    <div>
      <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--loss-dim)', border: '1px solid var(--loss-dim)', borderRadius: '8px' }}>
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--text)', lineHeight: 1.5 }}>
          <strong>{name}</strong> {t().manual.overwrite}
        </p>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} className="btn">{t().importing.back}</button>
        <button onClick={onConfirm} className="btn btn-danger">
          {t().manual.replace}
        </button>
      </div>
    </div>
  );
}
