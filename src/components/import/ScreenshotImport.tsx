import { useEffect, useRef, useState } from 'react';
import type { Holding } from '../../types';
import {
  DEFAULT_SCREENSHOT_ACCOUNT, checkDrafts, findHeld, giveScreenshotConsent, hasScreenshotConsent, newAccountNote, rowStatus, screenshotAccount, toDrafts, toHolding,
  type ScreenshotDraft, type ScreenshotHolding,
} from '../../engine/screenshot';
import { ScreenshotError, sendScreenshot, toJpeg } from '../../services/screenshot';
import { MAX_ACCOUNT_NAME } from '../../engine/accountNames';

interface Props {
  accounts: string[];
  holdings: Holding[];
  selectedAccount: string;
  onSave: (account: string, rows: ScreenshotHolding[]) => void;
  onBack: () => void;
  onClose: () => void;
}

const STATUS_LABEL = { new: 'New', changed: 'Changed', unchanged: 'Unchanged' };
// Account names are trimmed, so the leading space cannot clash with one.
const NEW_ACCOUNT = ' new';

export function ScreenshotImport({ accounts, holdings, selectedAccount, onSave, onBack, onClose }: Props) {
  const [consent, setConsent] = useState(() => hasScreenshotConsent());
  const [choice, setChoice] = useState(accounts.includes(selectedAccount) ? selectedAccount : accounts.length === 1 ? accounts[0] : accounts.length ? '' : NEW_ACCOUNT);
  const [newName, setNewName] = useState(accounts.some(a => a.toLowerCase() === DEFAULT_SCREENSHOT_ACCOUNT.toLowerCase()) ? '' : DEFAULT_SCREENSHOT_ACCOUNT);
  const account = choice === NEW_ACCOUNT ? screenshotAccount(newName, accounts) : choice;
  const note = choice === NEW_ACCOUNT ? newAccountNote(newName, accounts) : null;
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [review, setReview] = useState<ReturnType<typeof toDrafts> | null>(null);
  const abort = useRef<AbortController>(null);

  useEffect(() => () => abort.current?.abort(), []);

  async function read(file: File | undefined) {
    if (!file) return;
    setFile(file);
    setError(null);
    setReading(true);
    abort.current = new AbortController();
    try {
      setReview(toDrafts(await sendScreenshot(await toJpeg(file), abort.current.signal)));
    } catch (e) {
      setError(e instanceof ScreenshotError ? e.message : new ScreenshotError('unavailable').message);
    } finally {
      setReading(false);
    }
  }

  if (!consent) {
    return (
      <>
        <p style={{ margin: '0 0 12px', fontSize: '14px', lineHeight: 1.6 }}>
          Your picture is sent to Anthropic's Claude, which sees <strong>everything in it</strong>, including share counts and dollar amounts.
          Crop out account numbers and names first. The app keeps neither the picture nor the reply.
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onBack} className="btn">Back</button>
          <button onClick={() => { giveScreenshotConsent(); setConsent(true); }} className="btn btn-primary">I understand</button>
        </div>
      </>
    );
  }

  const accountPicker = (
    <div style={{ marginBottom: '16px' }}>
      {accounts.length > 0 && (
        <label style={{ display: 'block', marginBottom: '8px' }}>
          <span className="field-label">Account</span>
          <select value={choice} onChange={e => setChoice(e.target.value)} className="field">
            <option value="" disabled>Pick account</option>
            {accounts.map(a => <option key={a} value={a}>{a}</option>)}
            <option value={NEW_ACCOUNT}>New account…</option>
          </select>
        </label>
      )}
      {choice === NEW_ACCOUNT && (
        <label style={{ display: 'block' }}>
          <span className="field-label">New account name</span>
          <input value={newName} maxLength={MAX_ACCOUNT_NAME} onChange={e => setNewName(e.target.value)} placeholder="e.g. Robinhood" className="field" />
          {note && <span style={{ display: 'block', marginTop: '4px', fontSize: '13px', color: 'var(--warn)' }}>{note}</span>}
        </label>
      )}
    </div>
  );

  if (!review) {
    return (
      <>
        {accountPicker}
        <label style={{ display: 'block', marginBottom: '16px' }}>
          <span className="field-label">Screenshot of your holdings (PNG, JPEG or WebP)</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!account || reading} onChange={e => void read(e.target.files?.[0])} className="field" />
          {file && <span style={{ display: 'block', marginTop: '4px', fontSize: '13px', color: 'var(--text-dim)' }}>Chosen: {file.name}</span>}
        </label>
        {reading && <p role="status" style={{ fontSize: '14px', color: 'var(--text-dim)' }}>Reading the picture…</p>}
        {error && <p role="alert" style={{ fontSize: '14px', color: 'var(--loss)' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onBack} className="btn">Back</button>
          {error && file && !reading && <button onClick={() => void read(file)} disabled={!account} className="btn btn-primary">Try again</button>}
        </div>
      </>
    );
  }

  const { rows, skippedCash } = review;
  const errors = checkDrafts(rows);
  const found = rows.map(toHolding);
  const changes = found.filter(r => rowStatus(holdings, account, r) !== 'unchanged').length;

  const edit = (id: number, patch: Partial<ScreenshotDraft>) =>
    setReview({ skippedCash, rows: rows.map(r => (r.id === id ? { ...r, ...patch } : r)) });

  function save() {
    onSave(account, found);
    onClose();
  }

  return (
    <>
      {accountPicker}
      <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-dim)' }}>
        Check each row against your brokerage. Holdings not listed here stay as they are.
        {skippedCash > 0 && ' Cash lines were skipped.'} Crypto is not imported.
      </p>
      <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
        {rows.map((row, i) => {
          const status = rowStatus(holdings, account, found[i]);
          const held = findHeld(holdings, account, found[i].ticker);
          return (
            <li key={row.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border-faint)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '8px' }}>
                <input aria-label="Ticker" value={row.ticker} onChange={e => edit(row.id, { ticker: e.target.value.toUpperCase() })} className="field" />
                <input aria-label="Shares" value={row.shares} onChange={e => edit(row.id, { shares: e.target.value })} inputMode="decimal" placeholder="Shares" className="field" />
                <input aria-label="Cost per share (optional)" value={row.cost} onChange={e => edit(row.id, { cost: e.target.value })} inputMode="decimal" placeholder="Cost (optional)" className="field" />
                <button onClick={() => setReview({ skippedCash, rows: rows.filter(r => r.id !== row.id) })} className="btn">Remove</button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '13px', color: errors[i] ? 'var(--loss)' : 'var(--text-dim)' }}>
                {errors[i] ?? STATUS_LABEL[status]}
                {!errors[i] && status === 'changed' && held && `: was ${held.shares.toLocaleString()} shares${held.costBasis ? ` at $${held.costBasis.toFixed(2)}` : ''}`}
              </p>
            </li>
          );
        })}
      </ul>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={() => setReview(null)} className="btn">Back</button>
        <button onClick={save} disabled={!account || changes === 0 || errors.some(Boolean)} className="btn btn-primary">Save</button>
      </div>
    </>
  );
}
