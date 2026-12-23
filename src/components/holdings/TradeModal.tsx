import { useEffect, useState } from 'react';
import type { Holding } from '../../types';
import { cashChangeForTrade } from '../../engine/trade';
import { isTradeDate, MIN_TRADE_DATE } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import { INPUT, LABEL } from './formStyles';

interface Props {
  accounts: string[];
  initialAccount: string;
  holdings: Holding[];
  onTrade: (ticker: string, account: string, delta: number, price: number, date: string) => void;
  onClose: () => void;
}

const usd = (n: number) => `$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function TradeModal({ accounts, initialAccount, holdings, onTrade, onClose }: Props) {
  const [side, setSide]       = useState<'buy' | 'sell'>('buy');
  const [ticker, setTicker]   = useState('');
  const [account, setAccount] = useState(initialAccount);
  const [date, setDate]       = useState(() => localISODate());
  const [sharesInput, setSharesInput] = useState('');
  const [priceInput, setPriceInput]   = useState('');
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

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
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, padding: '24px' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '14px', width: '100%', maxWidth: '420px', padding: '28px', boxShadow: '0 16px 48px rgba(30,26,20,0.18)', position: 'relative' }}>
        <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: '14px', right: '14px', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', padding: '4px', lineHeight: 1 }}>×</button>
        <h2 style={{ margin: '0 0 20px', fontSize: '1rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em' }}>Record buy/sell</h2>

        <div style={{ display: 'flex', marginBottom: '20px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border)', width: 'fit-content' }}>
          {(['buy', 'sell'] as const).map((s, i) => (
            <button key={s} onClick={() => setSide(s)} style={{ padding: '6px 20px', fontSize: '0.78rem', fontWeight: side === s ? 500 : 400, background: side === s ? 'var(--accent)' : 'transparent', color: side === s ? '#fff' : 'var(--text-dim)', border: 'none', borderRight: i === 0 ? '1px solid var(--border)' : 'none', cursor: 'pointer' }}>
              {s === 'buy' ? 'Buy' : 'Sell'}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
          <div>
            <label style={LABEL}>Ticker</label>
            <input autoFocus value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} placeholder="AAPL" style={INPUT} />
          </div>
          <div>
            <label style={LABEL}>Account</label>
            <select value={account} onChange={e => setAccount(e.target.value)} style={{ ...INPUT, cursor: 'pointer' }}>
              {accounts.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label style={LABEL}>Shares</label>
            <input value={sharesInput} onChange={e => setSharesInput(e.target.value)} placeholder="5" inputMode="decimal" style={INPUT} />
          </div>
          <div>
            <label style={LABEL}>Price per share <span style={{ opacity: 0.5 }}>(opt.)</span></label>
            <input value={priceInput} onChange={e => setPriceInput(e.target.value)} placeholder="$180.00" inputMode="decimal" style={INPUT} />
          </div>
          <div>
            <label htmlFor="trade-date" style={LABEL}>Trade date</label>
            <input id="trade-date" type="date" value={date} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => setDate(e.target.value)} style={INPUT} />
          </div>
        </div>

        {cashChange !== 0 && (
          <p style={{ margin: '0 0 16px', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '0.78rem', color: 'var(--text-dim)' }}>
            Cash in this account {cashChange < 0 ? 'drops' : 'rises'} by {usd(cashChange)}.
          </p>
        )}
        {error && <p style={{ margin: '0 0 12px', fontSize: '0.75rem', color: 'var(--loss)', fontFamily: 'var(--font-mono)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} style={{ background: 'transparent', color: 'var(--text-dim)', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 18px', fontSize: '0.875rem', cursor: 'pointer' }}>Cancel</button>
          <button onClick={handleSave} style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', padding: '9px 18px', fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer' }}>
            Record {side}
          </button>
        </div>
      </div>
    </div>
  );
}
