import { useEffect, useRef, useState } from 'react';
import type { Holding } from '../../types';
import {
  DEFAULT_SCREENSHOT_ACCOUNT, changesCash, checkDrafts, costNote, findHeld, giveScreenshotConsent, hasScreenshotConsent, newAccountNote, rowStatus, screenshotAccount, toDrafts, toHolding,
  type ScreenshotDraft, type ScreenshotHolding,
} from '../../engine/screenshot';
import { ScreenshotError, sendScreenshot, toJpeg } from '../../services/screenshot';
import { MAX_ACCOUNT_NAME } from '../../engine/accountNames';
import { locale, t, usd, useMessage } from '../../i18n';

interface Props {
  accounts: string[];
  holdings: Holding[];
  selectedAccount: string;
  onSave: (account: string, rows: ScreenshotHolding[], cash?: number) => void;
  onBack: () => void;
  onClose: () => void;
}

// Account names are trimmed, so the leading space cannot clash with one.
const NEW_ACCOUNT = ' new';

export function ScreenshotImport({ accounts, holdings, selectedAccount, onSave, onBack, onClose }: Props) {
  const [consent, setConsent] = useState(() => hasScreenshotConsent());
  const [choice, setChoice] = useState(accounts.includes(selectedAccount) ? selectedAccount : accounts.length === 1 ? accounts[0] : accounts.length ? '' : NEW_ACCOUNT);
  const [newName, setNewName] = useState(accounts.some(a => a.toLowerCase() === DEFAULT_SCREENSHOT_ACCOUNT.toLowerCase()) ? '' : DEFAULT_SCREENSHOT_ACCOUNT);
  const account = choice === NEW_ACCOUNT ? screenshotAccount(newName, accounts) : choice;
  const note = choice === NEW_ACCOUNT ? newAccountNote(newName, accounts) : null;
  const [reading, setReading] = useState(false);
  const [error, setError] = useMessage();
  const [file, setFile] = useState<File | null>(null);
  const [review, setReview] = useState<ReturnType<typeof toDrafts> | null>(null);
  const abort = useRef<AbortController>(null);
  const [useCash, setUseCash] = useState(true);

  useEffect(() => () => abort.current?.abort(), []);

  async function read(file: File | undefined) {
    if (!file) return;
    setFile(file);
    setError(null);
    setReading(true);
    abort.current = new AbortController();
    try {
      const drafts = toDrafts(await sendScreenshot(await toJpeg(file), abort.current.signal));
      setReview(drafts);
      setUseCash(!drafts.cashIsBuyingPower);
    } catch (e) {
      setError((e instanceof ScreenshotError ? e : new ScreenshotError('unavailable')).text);
    } finally {
      setReading(false);
    }
  }

  if (!consent) {
    return (
      <>
        <p style={{ margin: '0 0 12px', fontSize: '14px', lineHeight: 1.6 }}>
          {t().screenshot.consentBefore} <strong>{t().screenshot.consentStrong}</strong>{t().screenshot.consentAfter}
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onBack} className="btn">{t().common.back}</button>
          <button onClick={() => { giveScreenshotConsent(); setConsent(true); }} className="btn btn-primary">{t().common.iUnderstand}</button>
        </div>
      </>
    );
  }

  const accountPicker = (
    <div style={{ marginBottom: '16px' }}>
      {accounts.length > 0 && (
        <label style={{ display: 'block', marginBottom: '8px' }}>
          <span className="field-label">{t().common.account}</span>
          <select value={choice} onChange={e => setChoice(e.target.value)} className="field">
            <option value="" disabled>{t().common.pickAccount}</option>
            {accounts.map(a => <option key={a} value={a}>{a}</option>)}
            <option value={NEW_ACCOUNT}>{t().screenshot.newAccount}</option>
          </select>
        </label>
      )}
      {choice === NEW_ACCOUNT && (
        <label style={{ display: 'block' }}>
          <span className="field-label">{t().screenshot.newAccountName}</span>
          <input value={newName} maxLength={MAX_ACCOUNT_NAME} onChange={e => setNewName(e.target.value)} placeholder={t().screenshot.namePlaceholder} className="field" />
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
          <span className="field-label">{t().screenshot.pick}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!account || reading} onChange={e => void read(e.target.files?.[0])} className="field" />
          {file && <span style={{ display: 'block', marginTop: '4px', fontSize: '13px', color: 'var(--text-dim)' }}>{t().screenshot.chosen(file.name)}</span>}
        </label>
        {reading && <p role="status" style={{ fontSize: '14px', color: 'var(--text-dim)' }}>{t().screenshot.reading}</p>}
        {error && <p role="alert" style={{ fontSize: '14px', color: 'var(--loss)' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onBack} className="btn">{t().common.back}</button>
          {error && file && !reading && <button onClick={() => void read(file)} disabled={!account} className="btn btn-primary">{t().common.tryAgain}</button>}
        </div>
      </>
    );
  }

  const { rows, cash, cashIsBuyingPower, cashLines } = review;
  const errors = checkDrafts(rows);
  const found = rows.map(toHolding);
  const savedCash = useCash && cash !== null ? cash : undefined;
  const changes = found.some(r => rowStatus(holdings, account, r) !== 'unchanged') || changesCash(holdings, account, savedCash);

  const edit = (id: number, patch: Partial<ScreenshotDraft>) =>
    setReview({ ...review, rows: rows.map(r => (r.id === id ? { ...r, ...patch } : r)) });

  function save() {
    onSave(account, found, savedCash);
    onClose();
  }

  return (
    <>
      {accountPicker}
      <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-dim)' }}>
        {t().screenshot.check} {t().screenshot.crypto}
      </p>
      <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
        {rows.map((row, i) => {
          const status = rowStatus(holdings, account, found[i]);
          const held = findHeld(holdings, account, found[i].ticker);
          const note = errors[i] ? null : costNote(holdings, account, found[i]);
          const unplaced = !!note && note.kind !== 'change' && note.unplaced;
          return (
            <li key={row.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border-faint)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '8px' }}>
                <input aria-label={t().common.ticker} value={row.ticker} onChange={e => edit(row.id, { ticker: e.target.value.toUpperCase() })} className="field" />
                <input aria-label={t().common.shares} value={row.shares} onChange={e => edit(row.id, { shares: e.target.value })} inputMode="decimal" placeholder={t().common.shares} className="field" />
                <input aria-label={t().screenshot.costLabel} value={row.cost} onChange={e => edit(row.id, { cost: e.target.value })} inputMode="decimal" placeholder={t().screenshot.costPlaceholder} className="field" />
                <button onClick={() => setReview({ ...review, rows: rows.filter(r => r.id !== row.id) })} className="btn">{t().common.remove}</button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '13px', color: errors[i] ? 'var(--loss)' : 'var(--text-dim)' }}>
                {errors[i] ?? t().screenshot.status[status]}
                {!errors[i] && held && held.shares !== found[i].shares && t().screenshot.was(held.shares, held.shares.toLocaleString(locale()))}
              </p>
              {note && (
                <p style={{ margin: '2px 0 0', fontSize: '13px', color: note.kind === 'none' || unplaced ? 'var(--warn)' : 'var(--text-dim)', fontWeight: unplaced ? 600 : undefined }}>
                  {note.kind === 'none' ? (unplaced ? t().screenshot.costUnplaced : t().screenshot.noCost)
                    : note.kind === 'kept' ? (unplaced ? t().screenshot.costUnplacedKept : t().screenshot.costKept)(usd(note.cost, { minimumFractionDigits: 2 }))
                    : t().screenshot.costChange(usd(note.from, { minimumFractionDigits: 2 }), usd(note.to, { minimumFractionDigits: 2 }))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {cash !== null && (
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px', marginBottom: '8px' }}>
          <input type="checkbox" checked={useCash} onChange={e => setUseCash(e.target.checked)} />
          <span>
            {t().screenshot.setCash(usd(cash, { minimumFractionDigits: 2 }))}
            {cashIsBuyingPower && <span style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)' }}>{t().screenshot.buyingPower}</span>}
          </span>
        </label>
      )}
      {cashLines.length > 0 && (
        <div style={{ marginBottom: '16px', fontSize: '13px', color: 'var(--text-dim)' }}>
          {t().screenshot.cashRead}
          <ul style={{ margin: '2px 0 0', paddingLeft: '20px' }}>
            {cashLines.map((line, i) => (
              <li key={i}>{t().screenshot.cashKinds[line.kind]}: {usd(line.amount, { minimumFractionDigits: 2 })} ({line.used ? t().screenshot.used : t().screenshot.notUsed})</li>
            ))}
          </ul>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={() => setReview(null)} className="btn">{t().common.back}</button>
        <button onClick={save} disabled={!account || !changes || errors.some(Boolean)} className="btn btn-primary">{t().common.save}</button>
      </div>
    </>
  );
}
