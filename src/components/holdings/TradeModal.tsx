import { useState } from 'react';
import type { Holding } from '../../types';
import { cashChangeForTrade, type Trade } from '../../engine/trade';
import { isTradeDate, MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { Modal } from '../ui/Modal';
import { TypeTrades } from './TypeTrades';

interface Props {
  accounts: string[];
  initialAccount: string;
  holdings: Holding[];
  selectedAccount: string;
  onSaveTrades: (trades: Trade[]) => void;
  onTrade: (ticker: string, account: string, delta: number, price: number, date: string) => void;
  onClose: () => void;
}

const usd = (n: number) => `$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function TradeModal({ accounts, initialAccount, holdings, selectedAccount, onTrade, onSaveTrades, onClose }: Props) {
  const [mode, setMode]       = useState<'form' | 'type'>('form');
  const [side, setSide]       = useState<'buy' | 'sell'>('buy');
  const [ticker, setTicker]   = useState('');
  const [account, setAccount] = useState(initialAccount);
  const [date, setDate]       = useState(() => localISODate());
  const [sharesInput, setSharesInput] = useState('');
  const [priceInput, setPriceInput]   = useState('');
  const [error, setError]     = useState<string | null>(null);

  const t      = ticker.trim().toUpperCase();
  const shares = parseFloat(sharesInput.replace(/[^0-9.]/g, '')) || 0;
  const price  = parseFloat(priceInput.replace(/[^0-9.]/g, '')) || 0;
  const delta  = side === 'buy' ? shares : -shares;
  const held   = holdings.find(h => h.ticker.toUpperCase() === t && h.account === account)?.shares ?? 0;
  const cashChange = shares > 0 && t ? cashChangeForTrade(holdings, t, account, delta, price) : 0;

  function handleSave() {
    if (!t) { setError('Enter a ticker.'); return; }
    if (!account) { setError('Select an account.'); return; }
    if (shares <= 0) { setError('Enter how many shares.'); return; }
    if (side === 'sell' && shares > held) {
      setError(held === 0 ? `You don't hold ${t} in ${account}.` : `You only hold ${held.toLocaleString()} shares of ${t} in ${account}.`);
      return;
    }
    if (!isTradeDate(date)) { setError('Pick a trade date from 1970 to today.'); return; }
    onTrade(t, account, delta, price, date);
    onClose();
  }

  return (
    <Modal title="Record buy/sell" maxWidth={mode === 'form' ? 440 : 640} onClose={onClose}>
        <div className="segmented" role="group" aria-label="How to record" style={{ marginBottom: '12px' }}>
          {(['form', 'type'] as const).map(m => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'form' ? 'Form' : 'Type it'}</button>
          ))}
        </div>

        {mode === 'type' ? (
          <TypeTrades accounts={accounts} holdings={holdings} selectedAccount={selectedAccount} onSave={onSaveTrades} onClose={onClose} />
        ) : (<>
          <div className="segmented" role="group" aria-label="Buy or sell" style={{ marginBottom: '16px' }}>
            {(['buy', 'sell'] as const).map(s => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{s === 'buy' ? 'Buy' : 'Sell'}</button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label htmlFor="trade-ticker" className="field-label">Ticker</label>
              <input id="trade-ticker" autoFocus value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} placeholder="AAPL" className="field" />
            </div>
            <div>
              <label htmlFor="trade-account" className="field-label">Account</label>
              <select id="trade-account" value={account} onChange={e => setAccount(e.target.value)} className="field" style={{ cursor: 'pointer' }}>
                {accounts.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="trade-shares" className="field-label">Shares</label>
              <input id="trade-shares" value={sharesInput} onChange={e => setSharesInput(e.target.value)} placeholder="5" inputMode="decimal" className="field" />
            </div>
            <div>
              <label htmlFor="trade-price" className="field-label">Price per share (optional)</label>
              <input id="trade-price" value={priceInput} onChange={e => setPriceInput(e.target.value)} placeholder="$180.00" inputMode="decimal" className="field" />
            </div>
            <div>
              <label htmlFor="trade-date" className="field-label">Trade date</label>
              <input id="trade-date" type="date" value={date} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => setDate(e.target.value)} className="field" />
            </div>
          </div>

          {cashChange !== 0 && (
            <p style={{ margin: '0 0 16px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>
              Cash in this account {cashChange < 0 ? 'drops' : 'rises'} by {usd(cashChange)}.
            </p>
          )}
          {error && <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--loss)' }}>{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button onClick={onClose} className="btn">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">
              Record {side}
            </button>
          </div>
        </>)}
    </Modal>
  );
}
