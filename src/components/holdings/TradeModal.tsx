import { useState } from 'react';
import type { Holding } from '../../types';
import { cashChangeForTrade, type Trade } from '../../engine/trade';
import { isTradeDate, MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { Modal } from '../ui/Modal';
import { TypeTrades } from './TypeTrades';
import { locale, t } from '../../i18n';

interface Props {
  accounts: string[];
  initialAccount: string;
  holdings: Holding[];
  selectedAccount: string;
  onSaveTrades: (trades: Trade[]) => void;
  onTrade: (ticker: string, account: string, delta: number, price: number, date: string) => void;
  onClose: () => void;
}

const amount = (n: number) => `$${Math.abs(n).toLocaleString(locale(), { maximumFractionDigits: 2 })}`;

export function TradeModal({ accounts, initialAccount, holdings, selectedAccount, onTrade, onSaveTrades, onClose }: Props) {
  const [mode, setMode]       = useState<'form' | 'type'>('form');
  const [side, setSide]       = useState<'buy' | 'sell'>('buy');
  const [ticker, setTicker]   = useState('');
  const [account, setAccount] = useState(initialAccount);
  const [date, setDate]       = useState(() => localISODate());
  const [sharesInput, setSharesInput] = useState('');
  const [priceInput, setPriceInput]   = useState('');
  const [error, setError]     = useState<string | null>(null);

  const symbol = ticker.trim().toUpperCase();
  const shares = parseFloat(sharesInput.replace(/[^0-9.]/g, '')) || 0;
  const price  = parseFloat(priceInput.replace(/[^0-9.]/g, '')) || 0;
  const delta  = side === 'buy' ? shares : -shares;
  const held   = holdings.find(h => h.ticker.toUpperCase() === symbol && h.account === account)?.shares ?? 0;
  const cashChange = shares > 0 && symbol ? cashChangeForTrade(holdings, symbol, account, delta, price) : 0;

  function handleSave() {
    if (!symbol) { setError(t().errors.enterTicker); return; }
    if (!account) { setError(t().errors.selectAccount); return; }
    if (shares <= 0) { setError(t().errors.enterShares); return; }
    if (side === 'sell' && shares > held) {
      setError(held === 0 ? t().errors.notHeld(symbol, account) : t().errors.onlyHold(held, held.toLocaleString(locale()), symbol, account));
      return;
    }
    if (!isTradeDate(date)) { setError(t().errors.pickTradeDate); return; }
    onTrade(symbol, account, delta, price, date);
    onClose();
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
          {error && <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--loss)' }}>{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button onClick={onClose} className="btn">{t().common.cancel}</button>
            <button onClick={handleSave} className="btn btn-primary">
              {t().trade.record[side]}
            </button>
          </div>
        </>)}
    </Modal>
  );
}
