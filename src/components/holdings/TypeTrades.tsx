import { useState } from 'react';
import type { Holding } from '../../types';
import type { Trade } from '../../engine/trade';
import { checkTrades, parseTrades, toTrade, type TradeDraft } from '../../engine/typedTrades';
import { MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { loadAccountAliases } from '../../storage/accountAliasStorage';

interface Props {
  accounts: string[];
  holdings: Holding[];
  selectedAccount: string;
  onSave: (trades: Trade[]) => void;
  onClose: () => void;
}

export function TypeTrades({ accounts, holdings, selectedAccount, onSave, onClose }: Props) {
  const [text, setText] = useState('');
  // null while typing.
  const [review, setReview] = useState<ReturnType<typeof parseTrades> | null>(null);

  if (!review) {
    return (
      <>
        <label htmlFor="typed-trades" className="field-label">One trade per line</label>
        {/* Spell check is off because some browsers send the text away to check it. */}
        <textarea
          id="typed-trades"
          autoFocus
          spellCheck={false}
          rows={5}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={'bought 10 AAPL at 190 in Roth\nsold 5 MSFT @ 410.5 taxable\nbuy 3 VTI on 12/20'}
          className="field"
          style={{ width: '100%', resize: 'vertical', marginBottom: '16px' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} className="btn">Cancel</button>
          <button
            onClick={() => setReview(parseTrades(text, { accounts, aliases: loadAccountAliases(), selectedAccount }))}
            disabled={!text.trim()}
            className="btn btn-primary"
          >
            Review
          </button>
        </div>
      </>
    );
  }

  const { rows, unread } = review;
  const errors = checkTrades(rows, holdings);

  const edit = (id: number, patch: Partial<TradeDraft>) =>
    setReview({ unread, rows: rows.map(r => (r.id === id ? { ...r, ...patch } : r)) });

  function save() {
    onSave(rows.map(toTrade));
    onClose();
  }

  return (
    <>
      {unread.length > 0 && (
        <div style={{ marginBottom: '12px', fontSize: '13px', color: 'var(--loss)' }}>
          <p style={{ margin: '0 0 4px' }}>These lines could not be read and will not be saved:</p>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            {unread.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        </div>
      )}
      {rows.length === 0 && <p style={{ fontSize: '14px', color: 'var(--text-dim)' }}>No trades to save.</p>}
      <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
        {rows.map((row, i) => (
          <li key={row.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border-faint)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '8px' }}>
              <input aria-label="Ticker" value={row.ticker} onChange={e => edit(row.id, { ticker: e.target.value.toUpperCase() })} className="field" />
              <select aria-label="Buy or sell" value={row.side} onChange={e => edit(row.id, { side: e.target.value as TradeDraft['side'] })} className="field">
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
              <input aria-label="Shares" value={row.shares} onChange={e => edit(row.id, { shares: e.target.value })} inputMode="decimal" placeholder="Shares" className="field" />
              <input aria-label="Price per share (optional)" value={row.price} onChange={e => edit(row.id, { price: e.target.value })} inputMode="decimal" placeholder="Price (optional)" className="field" />
              <select aria-label="Account" value={row.account} onChange={e => edit(row.id, { account: e.target.value })} className="field">
                <option value="" disabled>Pick account</option>
                {accounts.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <input aria-label="Trade date" type="date" value={row.date} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => edit(row.id, { date: e.target.value })} className="field" />
              <button onClick={() => setReview({ unread, rows: rows.filter(r => r.id !== row.id) })} className="btn">Remove</button>
            </div>
            {errors[i] && <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--loss)' }}>{errors[i]}</p>}
          </li>
        ))}
      </ul>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={() => setReview(null)} className="btn">Back</button>
        <button onClick={save} disabled={rows.length === 0 || errors.some(Boolean)} className="btn btn-primary">Save</button>
      </div>
    </>
  );
}
