import { useEffect, useState } from 'react';
import { addTrade, isStaleQuote, splitFactor, nyDate, summarize, tradeShares, type Playground, type PriceCache, type Side, type Source } from '../../engine/playground';
import { readAmount } from '../../engine/number';
import { isCashLike } from '../../engine/ideas';
import { updatePrices } from '../../services/playgroundPrices';
import { loadPlaygroundPrices } from '../../storage/playgroundStorage';
import { NoKeyError } from '../../services/marketData';
import { Modal } from '../ui/Modal';
import { locale, t, usd, type Text } from '../../i18n';

export interface PretendDraft {
  /** Empty when the ticker is still to be typed; a given one is fixed, and so is its source. */
  ticker: string;
  source: Source;
  side: Side;
  /** Holdings to pick from instead of the fixed ticker. */
  choices?: { ticker: string; source: Source }[];
}

interface Props {
  draft: PretendDraft;
  playground: Playground;
  finnhubKey: string | null;
  onSave: (next: Playground) => void;
  onClose: () => void;
}

type Priced = { symbol: string; price?: number; date?: string; cache?: PriceCache; error?: Text };

export function PretendTradeModal({ draft, playground, finnhubKey, onSave, onClose }: Props) {
  const [ticker, setTicker] = useState(draft.ticker);
  const [source, setSource] = useState(draft.source);
  const [unit, setUnit] = useState<'usd' | 'shares'>('usd');
  const [input, setInput] = useState('');
  const [priced, setPriced] = useState<Priced | null>(null);
  const [error, setError] = useState<'amount' | 'cash' | 'shares' | null>(null);
  const symbol = ticker.trim().toUpperCase();
  const valid = /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(symbol) && !isCashLike({ assetType: '', ticker: symbol });

  useEffect(() => {
    if (!valid) return;
    let live = true;
    const timer = setTimeout(async () => {
      let next: Priced = { symbol, error: () => t().playground.noPrice(symbol) };
      try {
        const { cache, fresh } = await updatePrices([symbol], finnhubKey, playground.date);
        const quote = fresh[symbol];
        if (quote && draft.side === 'buy' && isStaleQuote(quote.asOf, Date.now())) {
          next = { symbol, error: () => t().playground.stopped(symbol, nyDate(quote.asOf)) };
        } else if (quote) next = { symbol, price: quote.price, date: nyDate(quote.asOf), cache };
      } catch (err) {
        if (err instanceof NoKeyError) next = { symbol, error: err.text };
      }
      if (live) setPriced(next);
    }, draft.ticker ? 0 : 600);
    return () => { live = false; clearTimeout(timer); };
  }, [symbol, valid, finnhubKey, playground.date, draft.ticker, draft.side]);

  const current = valid && priced?.symbol === symbol ? priced : null;
  const { lines, cash } = summarize(playground, current?.cache ?? loadPlaygroundPrices());
  const line = lines.find(l => l.ticker === symbol && l.source === source);
  // Counted as of the price's date, so a later split does not change what can be sold.
  const held = line && current?.date
    ? line.shares / splitFactor(current.cache?.history[symbol]?.splits ?? [], current.date)
    : line?.shares ?? 0;
  const amount = readAmount(input);
  const count = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 4 });

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!current?.price || !current.date) return;
    const result = tradeShares({ side: draft.side, unit, amount, price: current.price, held, cash });
    if ('error' in result) { setError(result.error); return; }
    onSave(addTrade(playground, { date: current.date, ticker: symbol, shares: result.shares, price: current.price, source }));
    onClose();
  }

  return (
    <Modal title={t().playground.tradeTitle[draft.side]} className="pretend" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <span className="chip pretend">{t().playground.pretend}</span>
          <span className="chip">{t().playground.source[source]}</span>
        </div>
        <label>
          <span className="field-label">{t().common.ticker}</span>
          {draft.choices ? (
            <select
              className="field"
              value={draft.choices.findIndex(c => c.ticker === ticker && c.source === source)}
              onChange={e => {
                const picked = draft.choices![Number(e.target.value)];
                setTicker(picked.ticker);
                setSource(picked.source);
                setInput('');
                setError(null);
              }}
            >
              {draft.choices.map((c, i) => <option key={i} value={i}>{c.ticker} · {t().playground.source[c.source]}</option>)}
            </select>
          ) : (
            <input className="field" value={ticker} readOnly={!!draft.ticker} autoFocus={!draft.ticker} onChange={e => { setTicker(e.target.value.toUpperCase()); setError(null); }} placeholder="AAPL" />
          )}
        </label>
        <p role="status" style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>
          {current?.price ? t().playground.priceOn(usd(current.price), current.date!)
            : current?.error ? current.error()
            : valid ? t().common.loading : t().errors.enterTicker}
        </p>
        <p style={{ margin: 0, fontSize: '13px' }}>
          {draft.side === 'buy' ? t().playground.cashLeft(usd(cash)) : t().playground.youHave(count(held), usd(held * (current?.price ?? 0)))}
        </p>
        <div role="group" aria-label={t().playground.amountIn} className="segmented" style={{ alignSelf: 'flex-start' }}>
          {(['usd', 'shares'] as const).map(u => (
            <button type="button" key={u} aria-pressed={unit === u} onClick={() => { setUnit(u); setInput(''); setError(null); }}>{u === 'usd' ? t().playground.dollars : t().common.shares}</button>
          ))}
        </div>
        <label>
          <span className="field-label">{unit === 'usd' ? t().playground.dollars : t().common.shares}</span>
          <input className="field" inputMode="decimal" autoFocus={!!draft.ticker} value={input} onChange={e => { setInput(e.target.value); setError(null); }} />
        </label>
        {draft.side === 'sell' && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => { setUnit('shares'); setInput(held.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })); setError(null); }}>{t().playground.sellAll}</button>}
        {error && <p role="alert" style={{ margin: 0, color: 'var(--loss)', fontSize: '13px' }}>{t().playground.refused[error]}</p>}
        <button type="submit" className="btn btn-pretend" disabled={!current?.price}>{t().playground.confirmTrade[draft.side]}</button>
      </form>
    </Modal>
  );
}
