import { useState } from 'react';
import type { Holding } from '../../types';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

interface Props {
  ticker: string;
  initialAccount: string;
  accounts: string[];           // accounts that hold this ticker
  holdings: Holding[];
  onDirectEdit: (ticker: string, account: string, patch: Partial<Holding>) => void;
  onClose: () => void;
}

const parse = (text: string) => parseFloat(text.replace(/[^0-9.]/g, ''));

/** Corrects a holding's shares, average cost or last price. Trades go through "Record buy/sell". */
export function PositionEditModal({ ticker, initialAccount, accounts, holdings, onDirectEdit, onClose }: Props) {
  const [account, setAccount] = useState(initialAccount);
  const existing = holdings.find(h => h.ticker.toUpperCase() === ticker.toUpperCase() && h.account === account);

  return (
    <Modal title={t().holdings.editTicker(ticker)} maxWidth={440} onClose={onClose}>
      {accounts.length > 1 && (
        <div style={{ marginBottom: '16px' }}>
          <label htmlFor="edit-account" className="field-label">{t().common.account}</label>
          <select id="edit-account" className="field" value={account} onChange={e => setAccount(e.target.value)}>
            {accounts.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      )}
      {existing && (
        // Keyed so that switching account starts from that account's numbers.
        <EditForm
          key={account}
          holding={existing}
          onSave={patch => { onDirectEdit(ticker, account, patch); onClose(); }}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
}

function EditForm({ holding, onSave, onCancel }: { holding: Holding; onSave: (patch: Partial<Holding>) => void; onCancel: () => void }) {
  const [shares, setShares] = useState(String(holding.shares));
  const [cost, setCost]     = useState(holding.costBasis != null ? String(holding.costBasis) : '');
  const [price, setPrice]   = useState(String(holding.lastPrice));
  const [error, setError]   = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const newShares = parse(shares);
    if (isNaN(newShares)) { setError(t().edit.badShares); return; }
    if (newShares === 0) { setError(t().edit.zeroShares); return; }
    const patch: Partial<Holding> = { shares: newShares };
    if (!isNaN(parse(cost))) patch.costBasis = parse(cost);
    if (!isNaN(parse(price))) patch.lastPrice = parse(price);
    onSave(patch);
  }

  return (
    <form onSubmit={submit}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div>
          <label htmlFor="edit-shares" className="field-label">{t().edit.totalShares}</label>
          <input id="edit-shares" autoFocus className="field" value={shares} onChange={e => setShares(e.target.value)} placeholder="10" inputMode="decimal" />
        </div>
        <div>
          <label htmlFor="edit-cost" className="field-label">{t().edit.averageCost}</label>
          <input id="edit-cost" className="field" value={cost} onChange={e => setCost(e.target.value)} placeholder={t().edit.optional} inputMode="decimal" />
        </div>
        <div>
          <label htmlFor="edit-price" className="field-label">{t().edit.lastPrice}</label>
          <input id="edit-price" className="field" value={price} onChange={e => setPrice(e.target.value)} placeholder={t().edit.optional} inputMode="decimal" />
        </div>
      </div>
      {error && <p role="alert" style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--loss)' }}>{error}</p>}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button type="button" className="btn" onClick={onCancel}>{t().common.cancel}</button>
        <button type="submit" className="btn btn-primary">{t().common.save}</button>
      </div>
    </form>
  );
}
