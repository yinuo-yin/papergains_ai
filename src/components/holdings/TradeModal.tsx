import { useState } from 'react';
import type { Holding } from '../../types';
import { cashChangeForTrade, cashTooSmall, needsPrice, roundShares, type Trade } from '../../engine/trade';
import { isTradeDate, MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { Modal } from '../ui/Modal';
import { TypeTrades } from './TypeTrades';
import { parseAmount } from '../../engine/number';
import { isTicker } from '../../engine/typedTrades';
import { locale, t } from '../../i18n';

interface Props {
  accounts: string[];
  initialAccount: string;
  holdings: Holding[];
  selectedAccount: string;
  onSaveTrades: (trades: Trade[]) => void;
  onTrade: (ticker: string, account: string, delta: number, price: number, date: string) => void;
  onUpdateCash: (account: string) => void;
  onClose: () => void;
}

const amount = (n: number) => `$${Math.abs(n).toLocaleString(locale(), { maximumFractionDigits: 2 })}`;

export function TradeModal({ accounts, initialAccount, holdings, selectedAccount, onTrade, onSaveTrades, onUpdateCash, onClose }: Props) {
  const [mode, setMode]       = useState<'form' | 'type'>('form');
  const [side, setSide]       = useState<'buy' | 'sell'>('buy');
  const [ticker, setTicker]   = useState('');
  const [account, setAccount] = useState(initialAccount);
  const [date, setDate]       = useState(() => localISODate());
  const [sharesInput, setSharesInput] = useState('');
  const [priceInput, setPriceInput]   = useState('');
  const [error, setError]     = useState<string | null>(null);

  const symbol = ticker.trim().toUpperCase();
  const shares = parseAmount(sharesInput) ?? 0;
  const price  = parseAmount(priceInput) ?? 0;
  const delta  = side === 'buy' ? shares : -shares;
  const held   = roundShares(holdings.find(h => h.ticker.toUpperCase() === symbol && h.account === account)?.shares ?? 0);
  const cashChange = shares > 0 && symbol ? cashChangeForTrade(holdings, symbol, account, delta, price) : 0;

  const unpaid = cashTooSmall(holdings, symbol, account, delta, price);

  /** False when the form is refused. */
  function handleSave(): boolean {
    const refuse = (message: string) => { setError(message); return false; };
    if (!symbol) return refuse(t().errors.enterTicker);
    // A ticker you already hold passes even if imported in another form.
    if (held === 0 && !isTicker(symbol)) return refuse(t().errors.badTicker);
    if (!account) return refuse(t().errors.selectAccount);
    if (shares <= 0) return refuse(t().errors.enterShares);
    if (priceInput.trim() && price <= 0) return refuse(t().errors.priceAboveZero);
    if (side === 'buy' && !price && needsPrice(holdings, symbol)) return refuse(t().errors.needPrice(symbol));
    if (side === 'sell' && shares > held) {
      return refuse(held === 0 ? t().errors.notHeld(symbol, account) : t().errors.onlyHold(held, held.toLocaleString(locale()), symbol, account));
    }
    if (!isTradeDate(date)) return refuse(t().errors.pickTradeDate);
    onTrade(symbol, account, delta, price, date);
    onClose();
    return true;
  }

  return (
    <Modal title={t().header.record} maxWidth={mode === 'form' ? 440 : 640} onClose={onClose}>
        <div className="segmented" role="group" aria-label={t().trade.how} style={{ marginBottom: '12px' }}>
          {(['form', 'type'] as const).map(m => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'form' ? t().trade.form : t().trade.typeIt}</button>
          ))}
        </div>

        {mode === 'type' ? (
          <TypeTrades accounts={accounts} holdings={holdings} selectedAccount={selectedAccount} onSave={onSaveTrades} onClose={onClose} />
        ) : (<>
          <div className="segmented" role="group" aria-label={t().trade.buyOrSell} style={{ marginBottom: '16px' }}>
            {(['buy', 'sell'] as const).map(s => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{t().common[s]}</button>
            ))}
          </div>

          <form onSubmit={e => { e.preventDefault(); handleSave(); }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label htmlFor="trade-ticker" className="field-label">{t().common.ticker}</label>
              <input id="trade-ticker" autoFocus value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} placeholder="AAPL" className="field" />
            </div>
            <div>
              <label htmlFor="trade-account" className="field-label">{t().common.account}</label>
              <select id="trade-account" value={account} onChange={e => setAccount(e.target.value)} className="field" style={{ cursor: 'pointer' }}>
                {accounts.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="trade-shares" className="field-label">{t().common.shares}</label>
              <input id="trade-shares" value={sharesInput} onChange={e => setSharesInput(e.target.value)} placeholder="5" inputMode="decimal" className="field" />
            </div>
            <div>
              <label htmlFor="trade-price" className="field-label">{t().trade.priceOptional}</label>
              <input id="trade-price" value={priceInput} onChange={e => setPriceInput(e.target.value)} placeholder="$180.00" inputMode="decimal" className="field" />
            </div>
            <div>
              <label htmlFor="trade-date" className="field-label">{t().trade.tradeDate}</label>
              <input id="trade-date" type="date" value={date} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => setDate(e.target.value)} className="field" />
            </div>
          </div>

          {cashChange !== 0 && (
            <p style={{ margin: '0 0 16px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
              {t().trade.cashChange(amount(cashChange), cashChange < 0)}
            </p>
          )}
          {unpaid && (
            <p role="status" style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--warn)' }}>
              {t().trade.cashShort(account)}{' '}
              <button type="button" className="link-btn" onClick={() => { if (handleSave()) onUpdateCash(account); }}>{t().trade.recordAndUpdateCash}</button>
            </p>
          )}
          {error && <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--loss)' }}>{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" onClick={onClose} className="btn">{t().common.cancel}</button>
            <button type="submit" className="btn btn-primary">
              {t().trade.record[side]}
            </button>
          </div>
          </form>
        </>)}
    </Modal>
  );
}
