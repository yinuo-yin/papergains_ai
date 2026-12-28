import { useRef, useState } from 'react';
import type { Holding } from '../../types';
import { parseFidelityCSV, type FidelityParseResult } from '../../parsers/fidelity';
import { isPaperGainsCSV, parsePaperGainsCSV } from '../../parsers/papergains';
import { saveDryPowder } from '../../storage/portfolioStorage';
import { loadAccountAliases } from '../../storage/accountAliasStorage';
import { importNames } from '../../engine/accountNames';
import { cashToInvest, type CashEntryMode } from '../../engine/cash';
import { mergeDuplicates } from '../../engine/trade';
import { useVaultController } from '../../vault/VaultContext';
import { buddyAccess, type BuddyAccess } from '../../engine/buddyChat';
import type { ScreenshotHolding } from '../../engine/screenshot';
import { BrokerLinks } from './BrokerLinks';
import { ScreenshotImport } from './ScreenshotImport';
import { Modal } from '../ui/Modal';
import { t, usd } from '../../i18n';

interface Props {
  onClose: () => void;
  importAccounts: (imports: { account: string; holdings: Holding[] }[]) => void;
  existingAccounts: string[];
  onManualEntry?: () => void;
  /** The last three are what the screenshot import needs. */
  holdings?: Holding[];
  selectedAccount?: string;
  onSaveScreenshot?: (account: string, rows: ScreenshotHolding[], cash?: number) => void;
}

type Step = 'upload' | 'select' | 'cash' | 'drypowder-detail' | 'confirm' | 'done' | 'screenshot';
type CashChoice = 'keep' | 'exclude' | 'drypowder';

interface ImportSummary { positions: number; accounts: number }

// ── Main component ────────────────────────────────────────────────────────────

export function ImportModal({ onClose, importAccounts, existingAccounts, onManualEntry, holdings = [], selectedAccount = 'all', onSaveScreenshot }: Props) {
  const access = buddyAccess(useVaultController().phase.kind);
  const [step, setStep]                 = useState<Step>('upload');
  const [isDragging, setIsDragging]     = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [parseResult, setParseResult]   = useState<FidelityParseResult | null>(null);
  const [selected, setSelected]         = useState<Set<string>>(new Set());
  const [names, setNames]               = useState<Record<string, string>>({});
  const [summary, setSummary]           = useState<ImportSummary | null>(null);
  const [cashChoice, setCashChoice]           = useState<CashChoice>('keep');
  const [dryPowderInputs, setDryPowderInputs] = useState<Record<string, string>>({});
  const [dryPowderMode, setDryPowderMode]     = useState<Record<string, CashEntryMode>>({});
  const [isBackup, setIsBackup]               = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── File handling ──────────────────────────────────────────────────────────

  function processFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError(t().errors.csvOnly);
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
        setError(t().errors.noPositions);
        return;
      }
      const aliases = loadAccountAliases();
      setIsBackup(backup);
      setParseResult(result);
      setSelected(new Set(result.accounts.map(a => a.accountNumber)));
      setNames(importNames(result.accounts, aliases, existingAccounts));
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
        const entry = cashToInvest(dryPowderInputs[acct.accountNumber] ?? '', mode, totalCash);
        const amt = typeof entry === 'number' ? entry : 0;
        holdings = holdings.filter(h => h.assetType !== 'cash');
        if (amt > 0) {
          holdings = [...holdings, {
            id: `cash-${acct.accountNumber}-${Date.now()}`,
            ticker: 'CASH',
            name: t().importing.cashName,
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
    setSummary({ positions: imports.reduce((n, i) => n + mergeDuplicates(i.holdings).length, 0), accounts: imports.length });
    setStep('done');
  }

  const selectedCount = selected.size;
  const found = parseResult?.accounts.length ?? 0;
  const { titles } = t().importing;
  const title = {
    upload: titles.upload,
    select: t().importing.accountsFound(found),
    cash: titles.cash,
    'drypowder-detail': titles.drypowder,
    confirm: titles.confirm,
    done: titles.done,
    screenshot: titles.screenshot,
  }[step];
  const chosenNames = (parseResult?.accounts ?? [])
    .filter(a => selected.has(a.accountNumber))
    .map(a => names[a.accountNumber]?.trim() || a.suggestedName);
  const sameName = new Set(chosenNames).size < chosenNames.length;
  const canImport = selectedCount > 0 && parseResult !== null && !sameName;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <Modal title={title} maxWidth={560} onClose={onClose}>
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
          access={access}
          onScreenshot={() => setStep('screenshot')}
        />}

        {step === 'screenshot' && onSaveScreenshot && <ScreenshotImport
          accounts={existingAccounts}
          holdings={holdings}
          selectedAccount={selectedAccount}
          onSave={onSaveScreenshot}
          onBack={() => setStep('upload')}
          onClose={onClose}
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
          sameName={sameName}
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
    </Modal>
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
  access: BuddyAccess;
  onScreenshot: () => void;
}

function UploadStep({ isDragging, error, fileInputRef, onDragOver, onDragLeave, onDrop, onBrowse, onFileChange, onCancel, onManualEntry, access, onScreenshot }: UploadStepProps) {
  const member = access === 'member';
  return (
    <div>
      {access === 'member' ? (
        <div style={{ marginBottom: '24px' }}>
          <button onClick={onScreenshot} className="btn btn-primary" style={{ width: '100%' }}>{t().importing.fromScreenshot}</button>
          <p style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            {t().importing.screenshotNote}
          </p>
        </div>
      ) : (
        <p style={{ margin: '0 0 16px', fontSize: '14px', lineHeight: 1.5 }}>
          {t().importing.screenshotLocked[access]}
        </p>
      )}

      <p style={{ margin: '0 0 16px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {member ? t().importing.dropMember : t().importing.drop}
      </p>

      {/* Format hint */}
      <div style={{ marginBottom: '20px', padding: '14px', background: 'var(--bg-elevated)', borderRadius: '8px', fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.7 }}>
        <div style={{ fontWeight: 500, color: 'var(--text)', marginBottom: '6px' }}>{t().importing.formats}</div>
        <div style={{ marginBottom: '4px' }}>
          <span style={{ color: 'var(--text)' }}>{t().importing.fidelity}</span> {t().importing.fidelityHow}
        </div>
        <div>
          <span style={{ color: 'var(--text)' }}>{t().importing.backup}</span> {t().importing.backupHow}
        </div>
      </div>

      {/* Drop zone */}
      <button
        type="button"
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={onBrowse}
        style={{
          display: 'block',
          width: '100%',
          font: 'inherit',
          border: `1.5px dashed ${isDragging ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: '10px',
          padding: '32px 24px',
          textAlign: 'center',
          cursor: 'pointer',
          background: isDragging ? 'var(--accent-dim)' : 'var(--bg-elevated)',
          transition: 'border-color 0.15s, background 0.15s',
          marginBottom: '20px',
        }}
      >
        <span style={{ display: 'block', fontSize: '1.75rem', marginBottom: '12px', color: 'var(--text-dim)' }}>↑</span>
        <span style={{ display: 'block', fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '4px' }}>
          {isDragging ? t().importing.dropToUpload : t().importing.dropHere}
        </span>
        <span style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)' }}>
          {t().importing.or} <span style={{ color: 'var(--accent)', textDecoration: 'underline' }}>{t().importing.browse}</span>
        </span>
        <span style={{ display: 'block', marginTop: '16px', fontSize: '13px', color: 'var(--text-dim)' }}>
          Portfolio_Positions_*.csv · papergains-*.csv
        </span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        style={{ display: 'none' }}
        onChange={onFileChange}
      />

      {/* Error */}
      {error && (
        <div style={{ marginBottom: '16px', padding: '10px 14px', background: 'var(--loss-dim)', border: '1px solid var(--loss-dim)', borderRadius: '8px', fontSize: '14px', color: 'var(--loss)', lineHeight: 1.5 }}>
          {error}
        </div>
      )}

      {/* Broker quick-links */}
      <div style={{ marginBottom: '24px' }}>
        <BrokerLinks />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {onManualEntry ? (
          <button
            onClick={onManualEntry}
            className="link-btn"
          >
            {t().importing.manualInstead}
          </button>
        ) : <span />}
        <button onClick={onCancel} className="btn">{t().common.cancel}</button>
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
  sameName: boolean;
  existingAccounts: string[];
  onToggle: (num: string, checked: boolean) => void;
  onRename: (num: string, name: string) => void;
  onBack: () => void;
  onImport: () => void;
}

function SelectStep({ parseResult, selected, names, canImport, sameName, existingAccounts, onToggle, onRename, onBack, onImport }: SelectStepProps) {
  const { accounts } = parseResult;

  return (
    <div>
      <p style={{ margin: '0 0 24px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().importing.selectNote}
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
                gridTemplateColumns: '20px minmax(0, 1fr) auto',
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
                aria-label={t().importing.include(names[acct.accountNumber]?.trim() || acct.suggestedName)}
                checked={isSelected}
                onChange={e => onToggle(acct.accountNumber, e.target.checked)}
                style={{ accentColor: 'var(--accent)', width: '16px', height: '16px', cursor: 'pointer' }}
              />

              {/* Middle: masked number + name input + tickers */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-dim)', flexShrink: 0 }}>
                    {acct.maskedNumber === 'backup' ? t().importing.backupFile : acct.maskedNumber}
                  </span>
                  {existingAccounts.includes(names[acct.accountNumber]?.trim() || acct.suggestedName) && (
                    <span style={{ fontSize: '12px', padding: '1px 6px', borderRadius: '3px', background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid var(--loss-dim)', flexShrink: 0 }}>
                      {t().importing.willUpdate}
                    </span>
                  )}
                  <input
                    aria-label={t().importing.nameFor(acct.maskedNumber === 'backup' ? acct.suggestedName : acct.maskedNumber)}
                    value={names[acct.accountNumber] ?? acct.suggestedName}
                    onChange={e => onRename(acct.accountNumber, e.target.value)}
                    disabled={!isSelected}
                    placeholder={t().common.accountName}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: 'transparent',
                      border: 'none',
                      borderBottom: `1px solid ${isSelected ? 'var(--border)' : 'transparent'}`,
                      padding: '1px 2px',
                      fontSize: '14px',
                      fontWeight: 500,
                      color: 'var(--text-bright)',
                      outline: 'none',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {topTickers.map(t => (
                    <span key={t} style={{ fontSize: '12px', padding: '1px 6px', borderRadius: '3px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                      {t}
                    </span>
                  ))}
                  {rest > 0 && (
                    <span style={{ fontSize: '12px', color: 'var(--text-dim)', alignSelf: 'center' }}>
                      {t().importing.more(rest)}
                    </span>
                  )}
                </div>
              </div>

              {/* Position count */}
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)' }}>
                  {acct.holdings.length}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                  {t().importing.positionWord(acct.holdings.length)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {parseResult.skippedRows > 0 && (
        <p style={{ margin: '0 0 20px', fontSize: '13px', color: 'var(--text-dim)' }}>
          {t().importing.skipped(parseResult.skippedRows)}
        </p>
      )}

      {sameName && <p role="alert" style={{ margin: '0 0 20px', fontSize: '13px', color: 'var(--loss)' }}>{t().importing.sameName}</p>}

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} className="btn">{t().importing.back}</button>
        <button
          onClick={onImport}
          disabled={!canImport}
          className="btn btn-primary"
        >
          {t().importing.importSelected}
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

  const fmtUsd = (n: number) => usd(n, { maximumFractionDigits: 0 });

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
    <div>
      <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().importing.cashFound}
      </p>
      <div style={{ marginBottom: '20px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {cashAccounts.flatMap(a =>
          a.holdings.filter(h => h.assetType === 'cash').map((h, i) => (
            <span key={`${a.accountNumber}-${i}`} style={{ fontSize: '13px', color: 'var(--text)' }}>
              {h.ticker} · {fmtUsd(h.shares)} <span style={{ color: 'var(--text-dim)' }}>({names[a.accountNumber]?.trim() || a.suggestedName})</span>
            </span>
          ))
        )}
      </div>

      {/* Option A */}
      <label style={optStyle('keep')}>
        <input type="radio" name="cash-choice" checked={cashChoice === 'keep'} onChange={() => onChoiceChange('keep')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '2px' }}>{t().importing.keep}</div>
          <div style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 }}>{t().importing.keepNote}</div>
        </div>
      </label>

      {/* Option B */}
      <label style={optStyle('exclude')}>
        <input type="radio" name="cash-choice" checked={cashChoice === 'exclude'} onChange={() => onChoiceChange('exclude')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)', marginBottom: '2px' }}>{t().importing.exclude}</div>
          <div style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 }}>{t().importing.excludeNote}</div>
        </div>
      </label>

      {/* Option C — recommended */}
      <label style={optStyle('drypowder')}>
        <input type="radio" name="cash-choice" checked={cashChoice === 'drypowder'} onChange={() => onChoiceChange('drypowder')} style={{ accentColor: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)' }}>{t().importing.only}</span>
            <span style={{ fontSize: '12px', padding: '1px 6px', borderRadius: '3px', background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid var(--accent-dim)' }}>{t().importing.recommended}</span>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            {t().importing.onlyNote}
          </div>
        </div>
      </label>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
        <button onClick={onBack} className="btn">{t().importing.back}</button>
        <button
          onClick={onContinue}
          disabled={!canContinue}
          className="btn btn-primary"
        >
          {t().importing.continue}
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
    <div>
      <p style={{ margin: '0 0 24px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().importing.reviewChanges}
      </p>

      {conflictNames.length > 0 && (
        <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--loss-dim)', border: '1px solid var(--loss-dim)', borderRadius: '8px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--loss)', marginBottom: '8px' }}>
            {t().importing.replaced}
          </div>
          {conflictNames.map(name => (
            <div key={name} style={{ fontSize: '14px', color: 'var(--text-bright)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>→</span>
              {name}
            </div>
          ))}
        </div>
      )}

      {newNames.length > 0 && (
        <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--gain-dim)', border: '1px solid var(--gain-dim)', borderRadius: '8px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--gain)', marginBottom: '8px' }}>
            {t().importing.added}
          </div>
          {newNames.map(name => (
            <div key={name} style={{ fontSize: '14px', color: 'var(--text-bright)', padding: '3px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>→</span>
              {name}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} className="btn">{t().importing.back}</button>
        <button onClick={onConfirm} className="btn btn-primary">{t().importing.yesUpdate}</button>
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
  dryPowderMode: Record<string, CashEntryMode>;
  onInputChange: (accountNum: string, val: string) => void;
  onModeChange: (accountNum: string, mode: CashEntryMode) => void;
  onBack: () => void;
  onContinue: () => void;
}

function DryPowderDetailStep({ parseResult, selected, names, dryPowderInputs, dryPowderMode, onInputChange, onModeChange, onBack, onContinue }: DryPowderDetailStepProps) {
  const cashAccounts = parseResult.accounts.filter(
    a => selected.has(a.accountNumber) && a.holdings.some(h => h.assetType === 'cash'),
  );

  const fmtUsd = (n: number) => usd(n, { maximumFractionDigits: 0 });

  const rows = cashAccounts.map(a => {
    const totalCash = a.holdings.filter(h => h.assetType === 'cash').reduce((s, h) => s + h.shares, 0);
    const mode = dryPowderMode[a.accountNumber] ?? 'flat';
    return { a, totalCash, mode, entry: cashToInvest(dryPowderInputs[a.accountNumber] ?? '', mode, totalCash) };
  });
  const canContinue = rows.every(r => typeof r.entry === 'number');

  return (
    <div>
      <p style={{ margin: '0 0 24px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().importing.enterAmount}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
        {rows.map(({ a, totalCash, mode, entry }) => {
          const label = names[a.accountNumber]?.trim() || a.suggestedName;

          return (
            <div key={a.accountNumber} style={{ padding: '16px', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-faint)' }}>
              {/* Account name + CSV cash total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '12px' }}>
                <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)' }}>{label}</span>
                <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>
                  {t().importing.csvCash(fmtUsd(totalCash))}
                </span>
              </div>

              {/* $/% toggle */}
              <div className="segmented" role="group" aria-label={t().importing.amountType(label)} style={{ marginBottom: '10px', background: 'var(--border)' }}>
                {(['flat', 'pct'] as CashEntryMode[]).map(m => (
                  <button key={m} aria-pressed={mode === m} onClick={() => onModeChange(a.accountNumber, m)}>
                    {m === 'flat' ? t().importing.dollarAmount : t().importing.percentOfCash}
                  </button>
                ))}
              </div>

              {/* Input + live preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '14px', color: 'var(--text-dim)', pointerEvents: 'none' }}>
                    {mode === 'flat' ? '$' : '%'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={dryPowderInputs[a.accountNumber] ?? ''}
                    onChange={e => onInputChange(a.accountNumber, e.target.value)}
                    placeholder={mode === 'flat' ? '50000' : '100'}
                    aria-label={t().importing.cashFor(label)}
                    className="field"
                    style={{ paddingLeft: '26px' }}
                  />
                </div>
                {mode === 'pct' && typeof entry === 'number' && (
                  <span style={{ fontSize: '13px', color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                    = {fmtUsd(entry)}
                  </span>
                )}
              </div>
              {typeof entry === 'string' && (
                <p role="alert" style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--loss)' }}>{t().importing.cashRefused[entry]}</p>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={onBack} className="btn">{t().importing.back}</button>
        <button
          onClick={onContinue}
          disabled={!canContinue}
          className="btn btn-primary"
        >
          {t().importing.continue}
        </button>
      </div>
    </div>
  );
}

// ── Step: Done ────────────────────────────────────────────────────────────────

function DoneStep({ summary, onClose }: { summary: ImportSummary; onClose: () => void }) {
  return (
    <div style={{ padding: '24px 0', textAlign: 'center' }}>
      <div style={{ fontSize: '2rem', marginBottom: '16px', color: 'var(--gain)' }}>✓</div>
      <p style={{ margin: '0 0 32px', fontSize: '14px', color: 'var(--text-dim)' }}>
        {t().importing.doneLine(summary.positions, summary.accounts)}
      </p>
      <button onClick={onClose} className="btn btn-primary">
        {t().importing.view}
      </button>
    </div>
  );
}
