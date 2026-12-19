import { useEffect, useRef, useState } from 'react';
import type { Holding } from '../../types';
import { parseFidelityCSV, type FidelityParseResult } from '../../parsers/fidelity';
import { isPaperGainsCSV, parsePaperGainsCSV } from '../../parsers/papergains';
import { saveDryPowder } from '../../storage/portfolioStorage';
import { loadAccountAliases } from '../../storage/accountAliasStorage';
import { resolveAlias } from '../../engine/accountNames';
import { BrokerLinks } from './BrokerLinks';

interface Props {
  onClose: () => void;
  importAccounts: (imports: { account: string; holdings: Holding[] }[]) => void;
  existingAccounts: string[];
  onManualEntry?: () => void;
}

type Step = 'upload' | 'select' | 'cash' | 'drypowder-detail' | 'confirm' | 'done';
type DryPowderMode = 'flat' | 'pct';
type CashChoice = 'keep' | 'exclude' | 'drypowder';

interface ImportSummary { positions: number; accounts: number }

// ── Styles ────────────────────────────────────────────────────────────────────

const MODAL_CARD: React.CSSProperties = {
  background: 'var(--bg-subtle)',
  border: '1px solid var(--border)',
  borderRadius: '14px',
  width: '100%',
  maxWidth: '540px',
  maxHeight: '85vh',
  overflowY: 'auto',
  boxShadow: '0 16px 48px rgba(30,26,20,0.18)',
  position: 'relative',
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
  letterSpacing: '-0.01em',
};

// ── Main component ────────────────────────────────────────────────────────────

export function ImportModal({ onClose, importAccounts, existingAccounts, onManualEntry }: Props) {
  const [step, setStep]                 = useState<Step>('upload');
  const [isDragging, setIsDragging]     = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [parseResult, setParseResult]   = useState<FidelityParseResult | null>(null);
  const [selected, setSelected]         = useState<Set<string>>(new Set());
  const [names, setNames]               = useState<Record<string, string>>({});
  const [summary, setSummary]           = useState<ImportSummary | null>(null);
  const [cashChoice, setCashChoice]           = useState<CashChoice>('keep');
  const [dryPowderInputs, setDryPowderInputs] = useState<Record<string, string>>({});
  const [dryPowderMode, setDryPowderMode]     = useState<Record<string, DryPowderMode>>({});
  const [isBackup, setIsBackup]               = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lock body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // ── File handling ──────────────────────────────────────────────────────────

  function processFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.endsWith('.csv')) {
      setError('Please select a .csv file.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = e => {
      const text = e.target?.result as string;
      const backup = isPaperGainsCSV(text);
      const result = backup ? parsePaperGainsCSV(text) : parseFidelityCSV(text);
      if (result.error) { setError(result.error); return; }
      if (result.accounts.length === 0) {
        setError('No positions found. Make sure this is a Fidelity positions export or a papergains backup CSV.');
        return;
      }
      const aliases = loadAccountAliases();
      setIsBackup(backup);
      setParseResult(result);
      setSelected(new Set(result.accounts.map(a => a.accountNumber)));
      setNames(Object.fromEntries(result.accounts.map(a => [a.accountNumber, resolveAlias(a.suggestedName, aliases, existingAccounts)])));
      setStep('select');
    };
    reader.readAsText(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    processFile(e.dataTransfer.files[0]);
  }

  // ── Import ─────────────────────────────────────────────────────────────────

  function selectedHasCash(): boolean {
    if (!parseResult) return false;
    return parseResult.accounts
      .filter(a => selected.has(a.accountNumber))
      .some(a => a.holdings.some(h => h.assetType === 'cash'));
  }

  function conflicts(): string[] {
    if (!parseResult) return [];
    return parseResult.accounts
      .filter(a => selected.has(a.accountNumber))
      .map(a => names[a.accountNumber]?.trim() || a.suggestedName)
      .filter(name => existingAccounts.includes(name));
  }

  function handleSelectContinue() {
    // Backup files already have correct assetType — skip cash handling step
    if (!isBackup && selectedHasCash()) {
      setStep('cash');
    } else if (conflicts().length > 0) {
      setStep('confirm');
    } else {
      doImport();
    }
  }

  function handleCashContinue() {
    if (cashChoice === 'drypowder') {
      setStep('drypowder-detail');
    } else if (conflicts().length > 0) {
      setStep('confirm');
    } else {
      doImport();
    }
  }

  function handleDryPowderDetailContinue() {
    if (conflicts().length > 0) {
      setStep('confirm');
    } else {
      doImport();
    }
  }

  function doImport() {
    if (!parseResult) return;
    const imports: { account: string; holdings: Holding[] }[] = [];
    for (const acct of parseResult.accounts) {
      if (!selected.has(acct.accountNumber)) continue;
      const chosenName = names[acct.accountNumber]?.trim() || acct.suggestedName;
      let holdings = acct.holdings;

      if (cashChoice === 'exclude') {
        holdings = holdings.filter(h => h.assetType !== 'cash');
      } else if (cashChoice === 'drypowder') {
        // Drop CSV cash; replace with a single synthetic CASH holding at the resolved amount.
        // Flows through table/chart/weights like any cash position; exclude-cash toggle hides it.
        const totalCash = acct.holdings.filter(h => h.assetType === 'cash').reduce((s, h) => s + h.shares, 0);
        const mode = dryPowderMode[acct.accountNumber] ?? 'flat';
        const raw = parseFloat((dryPowderInputs[acct.accountNumber] ?? '').replace(/[^0-9.]/g, ''));
        const amt = isNaN(raw) ? 0 : mode === 'pct' ? (raw / 100) * totalCash : raw;
        holdings = holdings.filter(h => h.assetType !== 'cash');
        if (amt > 0) {
          holdings = [...holdings, {
            id: `cash-${acct.accountNumber}-${Date.now()}`,
            ticker: 'CASH',
            name: 'Cash (available to invest)',
            shares: amt,
            lastPrice: 1,
            assetType: 'cash' as const,
            account: chosenName,
          }];
        }
      }

      const namedHoldings = holdings.map(h => ({ ...h, account: chosenName }));
      imports.push({ account: chosenName, holdings: namedHoldings });
    }
    importAccounts(imports);
    saveDryPowder(null);
    setSummary({ positions: imports.reduce((n, i) => n + i.holdings.length, 0), accounts: imports.length });
    setStep('done');
  }

  const selectedCount = selected.size;
  const canImport = selectedCount > 0 && parseResult !== null;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30,26,20,0.45)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: '24px',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={MODAL_CARD}>
        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'transparent',
            border: 'none',
            color: 'var(--text-dim)',
            fontSize: '1.2rem',
            cursor: 'pointer',
            lineHeight: 1,
            padding: '4px',
          }}
          aria-label="Close"
        >
          ×
        </button>

        {step === 'upload' && <UploadStep
          isDragging={isDragging}
          error={error}
          fileInputRef={fileInputRef}
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onBrowse={() => fileInputRef.current?.click()}
          onFileChange={e => processFile(e.target.files?.[0])}
          onCancel={onClose}
          onManualEntry={onManualEntry}
        />}

        {step === 'cash' && parseResult && <CashStep
          parseResult={parseResult}
          selected={selected}
          names={names}
          cashChoice={cashChoice}
          onChoiceChange={setCashChoice}
          onBack={() => setStep('select')}
          onContinue={handleCashContinue}
        />}

        {step === 'drypowder-detail' && parseResult && <DryPowderDetailStep
          parseResult={parseResult}
          selected={selected}
          names={names}
          dryPowderInputs={dryPowderInputs}
          dryPowderMode={dryPowderMode}
          onInputChange={(num, val) => setDryPowderInputs(prev => ({ ...prev, [num]: val }))}
          onModeChange={(num, mode) => setDryPowderMode(prev => ({ ...prev, [num]: mode }))}
          onBack={() => setStep('cash')}
          onContinue={handleDryPowderDetailContinue}
        />}

        {step === 'select' && parseResult && <SelectStep
          parseResult={parseResult}
          selected={selected}
          names={names}
          canImport={canImport}
          existingAccounts={existingAccounts}
          onToggle={(num, checked) => setSelected(prev => {
            const next = new Set(prev);
            if (checked) next.add(num);
            else next.delete(num);
            return next;
          })}
          onRename={(num, name) => setNames(prev => ({ ...prev, [num]: name }))}
          onBack={() => setStep('upload')}
          onImport={handleSelectContinue}
        />}

        {step === 'confirm' && parseResult && <ConfirmStep
          conflictNames={conflicts()}
          newNames={parseResult.accounts
            .filter(a => selected.has(a.accountNumber))
            .map(a => names[a.accountNumber]?.trim() || a.suggestedName)
            .filter(name => !existingAccounts.includes(name))}
          onBack={() => setStep('select')}
          onConfirm={doImport}
        />}

        {step === 'done' && summary && <DoneStep
          summary={summary}
          onClose={onClose}
        />}
      </div>
    </div>
  );
}

// ── Step: Upload ──────────────────────────────────────────────────────────────

interface UploadStepProps {
  isDragging: boolean;
  error: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onDragOver: React.DragEventHandler;
  onDragLeave: () => void;
  onDrop: React.DragEventHandler;
  onBrowse: () => void;
  onFileChange: React.ChangeEventHandler<HTMLInputElement>;
  onCancel: () => void;
  onManualEntry?: () => void;
}

function UploadStep({ isDragging, error, fileInputRef, onDragOver, onDragLeave, onDrop, onBrowse, onFileChange, onCancel, onManualEntry }: UploadStepProps) {
  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        Import CSV
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Drop a Fidelity positions export or a papergains backup CSV below.
      </p>

      {/* Drop zone */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={onBrowse}
        style={{
          border: `1.5px dashed ${isDragging ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: '10px',
          padding: '48px 24px',
          textAlign: 'center',
          cursor: 'pointer',
          background: isDragging ? 'var(--accent-dim)' : 'var(--bg-elevated)',
          transition: 'border-color 0.15s, background 0.15s',
          marginBottom: '20px',
        }}
      >
        <div style={{ fontSize: '1.75rem', marginBottom: '12px', color: 'var(--text-dim)' }}>↑</div>
        <div style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '4px' }}>
          {isDragging ? 'Drop to upload' : 'Drop your CSV here'}
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
          or <span style={{ color: 'var(--accent)', textDecoration: 'underline' }}>click to browse</span>
        </div>
        <div style={{ marginTop: '16px', fontSize: '0.72rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
          Portfolio_Positions_*.csv · papergains-*.csv
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          style={{ display: 'none' }}
          onChange={onFileChange}
        />
      </div>

      {/* Error */}
      {error && (
        <div style={{ marginBottom: '16px', padding: '10px 14px', background: 'var(--loss-dim)', border: '1px solid rgba(184,50,37,0.2)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--loss)', lineHeight: 1.5 }}>
          {error}
        </div>
      )}

      {/* Broker quick-links */}
      <div style={{ marginBottom: '16px' }}>
        <BrokerLinks />
      </div>

      {/* Format hint */}
      <div style={{ marginBottom: '28px', padding: '14px', background: 'var(--bg-elevated)', borderRadius: '8px', fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: 1.7 }}>
        <div style={{ fontWeight: 500, color: 'var(--text)', marginBottom: '6px' }}>Accepted formats — auto-detected</div>
        <div style={{ marginBottom: '4px' }}>
          <span style={{ color: 'var(--text)' }}>Fidelity:</span> Accounts &amp; Trade → Portfolio → <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>⬇ Download</span> — do not open in Excel first.
        </div>
        <div>
          <span style={{ color: 'var(--text)' }}>papergains backup:</span> the <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>papergains-YYYY-MM-DD.csv</span> exported via ⬇ Export in the dashboard.
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {onManualEntry ? (
          <button
            onClick={onManualEntry}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '0.78rem', cursor: 'pointer', padding: 0, textDecoration: 'underline', textDecorationStyle: 'dotted' }}
          >
            Enter manually instead →
          </button>
        ) : <span />}
        <button onClick={onCancel} style={BTN_GHOST}>Cancel</button>
      </div>
    </div>
  );
}

// ── Step: Select accounts ─────────────────────────────────────────────────────

interface SelectStepProps {
  parseResult: FidelityParseResult;
  selected: Set<string>;
  names: Record<string, string>;
  canImport: boolean;
  existingAccounts: string[];
  onToggle: (num: string, checked: boolean) => void;
  onRename: (num: string, name: string) => void;
  onBack: () => void;
  onImport: () => void;
}

function SelectStep({ parseResult, selected, names, canImport, existingAccounts, onToggle, onRename, onBack, onImport }: SelectStepProps) {
  const { accounts } = parseResult;

  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        {accounts.length === 1 ? '1 account found' : `${accounts.length} accounts found`}
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Select which accounts to import and give them a name. Account numbers are hidden.
      </p>

      {/* Account list */}
      <div style={{ border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden', marginBottom: '20px' }}>
        {accounts.map((acct, i) => {
          const isSelected = selected.has(acct.accountNumber);
          const topTickers = acct.holdings.slice(0, 3).map(h => h.ticker);
          const rest = acct.holdings.length - topTickers.length;

          return (
            <div
              key={acct.accountNumber}
              style={{
                display: 'grid',
                gridTemplateColumns: '20px 1fr auto',
                gap: '14px',
                alignItems: 'center',
                padding: '16px 20px',
                borderBottom: i < accounts.length - 1 ? '1px solid var(--border-faint)' : 'none',
                background: isSelected ? 'transparent' : 'var(--bg-elevated)',
                opacity: isSelected ? 1 : 0.55,
                transition: 'opacity 0.15s, background 0.15s',
              }}
            >
              {/* Checkbox */}
              <input
                type="checkbox"
                checked={isSelected}
                onChange={e => onToggle(acct.accountNumber, e.target.checked)}
                style={{ accentColor: 'var(--accent)', width: '16px', height: '16px', cursor: 'pointer' }}
              />

              {/* Middle: masked number + name input + tickers */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-dim)', letterSpacing: '0.05em', flexShrink: 0 }}>
                    {acct.maskedNumber}
                  </span>
                  {existingAccounts.includes(names[acct.accountNumber]?.trim() || acct.suggestedName) && (
                    <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '3px', background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid rgba(184,50,37,0.2)', flexShrink: 0 }}>
                      will update
                    </span>
                  )}
                  <input
                    value={names[acct.accountNumber] ?? acct.suggestedName}
                    onChange={e => onRename(acct.accountNumber, e.target.value)}
                    disabled={!isSelected}
                    placeholder="Account name"
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      borderBottom: `1px solid ${isSelected ? 'var(--border)' : 'transparent'}`,
                      padding: '1px 2px',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      color: 'var(--text-bright)',
                      outline: 'none',
                      letterSpacing: '-0.01em',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {topTickers.map(t => (
                    <span key={t} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', padding: '1px 6px', borderRadius: '3px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                      {t}
                    </span>
                  ))}
                  {rest > 0 && (
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', alignSelf: 'center' }}>
                      +{rest} more
                    </span>
                  )}
                </div>
              </div>

              {/* Position count */}
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-bright)' }}>
                  {acct.holdings.length}
                </div>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                  {acct.holdings.length === 1 ? 'position' : 'positions'}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {parseResult.skippedRows > 0 && (
        <p style={{ margin: '0 0 20px', fontSize: '0.73rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
          {parseResult.skippedRows} non-position rows skipped (cash sweeps, pending activity, footer).
        </p>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={BTN_GHOST}>← Back</button>
        <button
          onClick={onImport}
          disabled={!canImport}
          style={{ ...BTN_PRIMARY, opacity: canImport ? 1 : 0.45, cursor: canImport ? 'pointer' : 'not-allowed' }}
        >
          Import selected →
        </button>
      </div>
    </div>
  );
}

// ── Step: Cash handling choice ────────────────────────────────────────────────

interface CashStepProps {
  parseResult: FidelityParseResult;
  selected: Set<string>;
  names: Record<string, string>;
  cashChoice: CashChoice;
  onChoiceChange: (c: CashChoice) => void;
  onBack: () => void;
  onContinue: () => void;
}

function CashStep({ parseResult, selected, names, cashChoice, onChoiceChange, onBack, onContinue }: CashStepProps) {
  const cashAccounts = parseResult.accounts.filter(
    a => selected.has(a.accountNumber) && a.holdings.some(h => h.assetType === 'cash'),
  );

  const fmtUsd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  const OPT: React.CSSProperties = {
    display: 'flex',
    gap: '12px',
    padding: '14px 16px',
    borderRadius: '8px',
    border: '1px solid var(--border)',
    cursor: 'pointer',
    marginBottom: '8px',
    transition: 'border-color 0.12s, background 0.12s',
  };

  function optStyle(id: CashChoice): React.CSSProperties {
    return {
      ...OPT,
      borderColor: cashChoice === id ? 'var(--accent)' : 'var(--border)',
      background:  cashChoice === id ? 'var(--accent-dim)' : 'transparent',
    };
  }

  const canContinue = true; // detail page handles validation for drypowder

  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        How should we handle cash?
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Cash found in your import:
      </p>
      <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {cashAccounts.flatMap(a =>
          a.holdings.filter(h => h.assetType === 'cash').map((h, i) => (
            <span key={`${a.accountNumber}-${i}`} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text)' }}>
              {h.ticker} · {fmtUsd(h.shares)} <span style={{ color: 'var(--text-dim)' }}>({names[a.accountNumber]?.trim() || a.suggestedName})</span>
            </span>
          ))
        )}
      </div>

      {/* Option A */}
      <div style={optStyle('keep')} onClick={() => onChoiceChange('keep')}>
        <input type="radio" checked={cashChoice === 'keep'} onChange={() => onChoiceChange('keep')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '2px' }}>Import cash as-is</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>Cash becomes part of your portfolio. The include/exclude toggle remains available on the dashboard.</div>
        </div>
      </div>

      {/* Option B */}
      <div style={optStyle('exclude')} onClick={() => onChoiceChange('exclude')}>
        <input type="radio" checked={cashChoice === 'exclude'} onChange={() => onChoiceChange('exclude')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '2px' }}>Exclude cash entirely</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>Cash positions are dropped — never stored, never counted. All weights recompute without cash.</div>
        </div>
      </div>

      {/* Option C — recommended */}
      <div style={optStyle('drypowder')} onClick={() => onChoiceChange('drypowder')}>
        <input type="radio" checked={cashChoice === 'drypowder'} onChange={() => onChoiceChange('drypowder')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-bright)' }}>Record dry powder only</span>
            <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '3px', background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid rgba(13,128,104,0.2)' }}>Recommended</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            Cash isn't imported. You specify how much per account you're willing to invest — shown as a cash position on the dashboard and excluded by the cash toggle.
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
        <button onClick={onBack} style={BTN_GHOST}>← Back</button>
        <button
          onClick={onContinue}
          disabled={!canContinue}
          style={{ ...BTN_PRIMARY, opacity: canContinue ? 1 : 0.45, cursor: canContinue ? 'pointer' : 'not-allowed' }}
        >
          Continue →
        </button>
      </div>
    </div>
  );
}

// ── Step: Confirm overwrite ───────────────────────────────────────────────────

interface ConfirmStepProps {
  conflictNames: string[];
  newNames: string[];
  onBack: () => void;
  onConfirm: () => void;
}

function ConfirmStep({ conflictNames, newNames, onBack, onConfirm }: ConfirmStepProps) {
  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        Confirm update
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Review what will change before importing.
      </p>

      {conflictNames.length > 0 && (
        <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--loss-dim)', border: '1px solid rgba(184,50,37,0.2)', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--loss)', marginBottom: '8px' }}>
            ↻ Existing data will be replaced
          </div>
          {conflictNames.map(name => (
            <div key={name} style={{ fontSize: '0.82rem', color: 'var(--text-bright)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-dim)' }}>→</span>
              {name}
            </div>
          ))}
        </div>
      )}

      {newNames.length > 0 && (
        <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--gain-dim)', border: '1px solid rgba(26,122,70,0.2)', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--gain)', marginBottom: '8px' }}>
            + New accounts will be added
          </div>
          {newNames.map(name => (
            <div key={name} style={{ fontSize: '0.82rem', color: 'var(--text-bright)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-dim)' }}>→</span>
              {name}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={BTN_GHOST}>← Back</button>
        <button onClick={onConfirm} style={BTN_PRIMARY}>Yes, update →</button>
      </div>
    </div>
  );
}

// ── Step: Dry powder detail ───────────────────────────────────────────────────

interface DryPowderDetailStepProps {
  parseResult: FidelityParseResult;
  selected: Set<string>;
  names: Record<string, string>;
  dryPowderInputs: Record<string, string>;
  dryPowderMode: Record<string, DryPowderMode>;
  onInputChange: (accountNum: string, val: string) => void;
  onModeChange: (accountNum: string, mode: DryPowderMode) => void;
  onBack: () => void;
  onContinue: () => void;
}

function DryPowderDetailStep({ parseResult, selected, names, dryPowderInputs, dryPowderMode, onInputChange, onModeChange, onBack, onContinue }: DryPowderDetailStepProps) {
  const cashAccounts = parseResult.accounts.filter(
    a => selected.has(a.accountNumber) && a.holdings.some(h => h.assetType === 'cash'),
  );

  const fmtUsd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  const canContinue = cashAccounts.every(a => (dryPowderInputs[a.accountNumber] ?? '').trim() !== '');

  return (
    <div style={{ padding: '32px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '32px' }}>
        How much cash per account?
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Enter a flat dollar amount or a percentage of the cash in that account.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
        {cashAccounts.map(a => {
          const label = names[a.accountNumber]?.trim() || a.suggestedName;
          const totalCash = a.holdings.filter(h => h.assetType === 'cash').reduce((s, h) => s + h.shares, 0);
          const mode = dryPowderMode[a.accountNumber] ?? 'flat';
          const raw = parseFloat((dryPowderInputs[a.accountNumber] ?? '').replace(/[^0-9.]/g, ''));
          const resolved = isNaN(raw) ? null : mode === 'pct' ? (raw / 100) * totalCash : raw;

          return (
            <div key={a.accountNumber} style={{ padding: '16px', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-faint)' }}>
              {/* Account name + CSV cash total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '12px' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-bright)' }}>{label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                  CSV cash: {fmtUsd(totalCash)}
                </span>
              </div>

              {/* $/% toggle */}
              <div style={{ display: 'flex', gap: '0', marginBottom: '10px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border)', width: 'fit-content' }}>
                {(['flat', 'pct'] as DryPowderMode[]).map((m, i) => (
                  <button
                    key={m}
                    onClick={() => onModeChange(a.accountNumber, m)}
                    style={{
                      padding: '5px 14px',
                      fontSize: '0.75rem',
                      fontWeight: mode === m ? 500 : 400,
                      background: mode === m ? 'var(--accent)' : 'transparent',
                      color: mode === m ? '#fff' : 'var(--text-dim)',
                      border: 'none',
                      borderRight: i === 0 ? '1px solid var(--border)' : 'none',
                      cursor: 'pointer',
                      transition: 'background 0.12s, color 0.12s',
                    }}
                  >
                    {m === 'flat' ? '$ amount' : '% of cash'}
                  </button>
                ))}
              </div>

              {/* Input + live preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-dim)', pointerEvents: 'none' }}>
                    {mode === 'flat' ? '$' : '%'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={dryPowderInputs[a.accountNumber] ?? ''}
                    onChange={e => onInputChange(a.accountNumber, e.target.value)}
                    placeholder={mode === 'flat' ? '50000' : '100'}
                    style={{ width: '100%', boxSizing: 'border-box', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '6px', padding: `6px 10px 6px ${mode === 'flat' ? '22px' : '22px'}`, fontSize: '0.82rem', color: 'var(--text-bright)', outline: 'none', fontFamily: 'var(--font-mono)' }}
                  />
                </div>
                {mode === 'pct' && resolved !== null && (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                    = {fmtUsd(resolved)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} style={BTN_GHOST}>← Back</button>
        <button
          onClick={onContinue}
          disabled={!canContinue}
          style={{ ...BTN_PRIMARY, opacity: canContinue ? 1 : 0.45, cursor: canContinue ? 'pointer' : 'not-allowed' }}
        >
          Continue →
        </button>
      </div>
    </div>
  );
}

// ── Step: Done ────────────────────────────────────────────────────────────────

function DoneStep({ summary, onClose }: { summary: ImportSummary; onClose: () => void }) {
  return (
    <div style={{ padding: '48px 32px', textAlign: 'center' }}>
      <div style={{ fontSize: '2rem', marginBottom: '16px', color: 'var(--gain)' }}>✓</div>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em' }}>
        Imported successfully
      </h2>
      <p style={{ margin: '0 0 32px', fontSize: '0.85rem', color: 'var(--text-dim)' }}>
        {summary.positions} position{summary.positions !== 1 ? 's' : ''} across{' '}
        {summary.accounts} account{summary.accounts !== 1 ? 's' : ''}
      </p>
      <button onClick={onClose} style={BTN_PRIMARY}>
        View portfolio
      </button>
    </div>
  );
}
