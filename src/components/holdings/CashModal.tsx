import { useState } from 'react';
import type { Holding, Quote } from '../../types';
import { buildSnapshot } from '../../engine/calc';
import { cashIn, cashLines, newCash, type CashMode } from '../../engine/cash';
import { isCashLike } from '../../engine/ideas';
import { Modal } from '../ui/Modal';
import { t, usd } from '../../i18n';

interface Props {
  accounts: string[];
  initialAccount: string;
  holdings: Holding[];
  quotes: Record<string, Quote>;
  onSave: (account: string, total: number) => void;
  /** Opens the holding editor on a cash line. */
  onEditRow: (ticker: string, account: string) => void;
  onClose: () => void;
}

const DIM: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };

/** Changes the cash in one account: a new total, or an amount added or taken out. */
export function CashModal({ accounts, initialAccount, holdings, quotes, onSave, onEditRow, onClose }: Props) {
  const [account, setAccount] = useState(initialAccount);
  const [mode, setMode] = useState<CashMode>('set');
  const [input, setInput] = useState('');

  const now = cashIn(holdings, account);
  const funds = buildSnapshot(holdings.filter(h => h.account === account && h.assetType !== 'cash' && isCashLike(h)), quotes).positions;
  const result = newCash(now, mode, input);
  const words = t().cash;

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (typeof result !== 'number') return;
    onSave(account, result);
    onClose();
  }

  return (
    <Modal title={words.update} maxWidth={440} onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label>
          <span className="field-label">{t().common.account}</span>
          <select className="field" value={account} onChange={e => setAccount(e.target.value)}>
            {accounts.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <p style={{ margin: 0 }}>{words.now} <strong>{usd(now)}</strong></p>
        {funds.map(f => <p key={f.ticker} style={DIM}>{words.fund(f.ticker, usd(f.marketValue))}</p>)}
        <div role="group" aria-label={words.how} className="segmented" style={{ alignSelf: 'flex-start' }}>
          {(['set', 'change'] as const).map(m => {
            const pressed = m === (mode === 'set' ? 'set' : 'change');
            return (
              <button type="button" key={m} aria-pressed={pressed} onClick={() => { if (pressed) return; setMode(m === 'set' ? 'set' : 'add'); setInput(''); }}>{words.modes[m]}</button>
            );
          })}
        </div>
        {mode !== 'set' && (
          <div role="group" aria-label={words.modes.change} className="segmented" style={{ alignSelf: 'flex-start' }}>
            {(['add', 'takeOut'] as const).map(m => (
              <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{words.modes[m]}</button>
            ))}
          </div>
        )}
        <label>
          <span className="field-label">{mode === 'set' ? words.newTotal : words.amount}</span>
          <input className="field" autoFocus inputMode="decimal" placeholder="$0.00" value={input} onChange={e => setInput(e.target.value)} />
        </label>
        {typeof result === 'number' && <p role="status" style={{ margin: 0 }}>{words.preview(usd(now), usd(result))}</p>}
        {typeof result === 'string' && <p role="alert" style={{ margin: 0, fontSize: '13px', color: 'var(--loss)' }}>{words.refused[result]}</p>}
        {cashLines(holdings, account).map(h => (
          <button key={h.id} type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => onEditRow(h.ticker, account)}>{words.asHolding(h.ticker)}</button>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button type="button" className="btn" onClick={onClose}>{t().common.cancel}</button>
          <button type="submit" className="btn btn-primary" disabled={typeof result !== 'number'}>{t().common.save}</button>
        </div>
      </form>
    </Modal>
  );
}
