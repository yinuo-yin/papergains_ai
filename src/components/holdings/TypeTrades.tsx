import { useState } from 'react';
import type { Holding } from '../../types';
import type { Trade } from '../../engine/trade';
import { checkTrades, parseTrades, pickAmount, toNumber, toTrade, unpaidRows, type TradeDraft } from '../../engine/typedTrades';
import { MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { loadAccountAliases } from '../../storage/accountAliasStorage';
import { t } from '../../i18n';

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
        <label htmlFor="typed-trades" className="field-label">{t().trade.onePerLine}</label>
        {/* Spell check is off because some browsers send the text away to check it. */}
        <textarea
          id="typed-trades"
          autoFocus
          spellCheck={false}
          rows={5}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={t().trade.placeholder}
          className="field"
          style={{ width: '100%', resize: 'vertical', marginBottom: '16px' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} className="btn">{t().common.cancel}</button>
          <button
            onClick={() => setReview(parseTrades(text, { accounts, aliases: loadAccountAliases(), selectedAccount }))}
            disabled={!text.trim()}
            className="btn btn-primary"
          >
            {t().trade.review}
          </button>
        </div>
      </>
    );
  }

  const { rows, unread } = review;
  const errors = checkTrades(rows, holdings);
  const unpaid = unpaidRows(rows, holdings);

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
          <p style={{ margin: '0 0 4px' }}>{t().trade.unread}</p>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            {unread.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        </div>
      )}
      {rows.length === 0 && <p style={{ fontSize: '14px', color: 'var(--text-dim)' }}>{t().trade.nothing}</p>}
      <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
        {rows.map((row, i) => (
          <li key={row.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border-faint)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '8px' }}>
              <input aria-label={t().common.ticker} value={row.ticker} onChange={e => edit(row.id, { ticker: e.target.value.toUpperCase() })} className="field" />
              <select aria-label={t().trade.buyOrSell} value={row.side} onChange={e => edit(row.id, { side: e.target.value as TradeDraft['side'] })} className="field">
                <option value="buy">{t().common.buy}</option>
                <option value="sell">{t().common.sell}</option>
              </select>
              <input aria-label={t().common.shares} value={row.shares} onChange={e => edit(row.id, { shares: e.target.value })} inputMode="decimal" placeholder={t().common.shares} className="field" />
              <input aria-label={t().trade.priceOptional} value={row.price} onChange={e => edit(row.id, { price: e.target.value })} inputMode="decimal" placeholder={t().trade.pricePlaceholder} className="field" />
              <select aria-label={t().common.account} value={row.account} onChange={e => edit(row.id, { account: e.target.value })} className="field">
                <option value="" disabled>{t().common.pickAccount}</option>
                {accounts.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <input aria-label={t().trade.tradeDate} type="date" value={row.date} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => edit(row.id, { date: e.target.value })} className="field" />
              <button onClick={() => setReview({ unread, rows: rows.filter(r => r.id !== row.id) })} className="btn">{t().common.remove}</button>
            </div>
            {row.askPrice && row.price.trim() && (
              <div role="group" aria-label={t().errors.pickAmount} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                <button onClick={() => edit(row.id, pickAmount(row, 'share'))} className="btn">{t().trade.isPerShare(row.price)}</button>
                <button onClick={() => edit(row.id, pickAmount(row, 'total'))} disabled={!(toNumber(row.shares) > 0)} className="btn">{t().trade.isTotal(row.price)}</button>
              </div>
            )}
            {errors[i] && <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--loss)' }}>{errors[i]}</p>}
            {!errors[i] && unpaid[i] && <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--warn)' }}>{t().trade.cashShort(row.account)}</p>}
          </li>
        ))}
      </ul>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={() => setReview(null)} className="btn">{t().common.back}</button>
        <button onClick={save} disabled={rows.length === 0 || errors.some(Boolean)} className="btn btn-primary">{t().common.save}</button>
      </div>
    </>
  );
}
