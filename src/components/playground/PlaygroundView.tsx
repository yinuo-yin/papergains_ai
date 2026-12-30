import { useState } from 'react';
import { BENCHMARK, nyDate, series, summarize, type Playground, type Source } from '../../engine/playground';
import { readAmount } from '../../engine/number';
import { usePlaygroundPrices } from '../../hooks/usePlayground';
import { updatePrices } from '../../services/playgroundPrices';
import { NoKeyError } from '../../services/marketData';
import { Modal } from '../ui/Modal';
import { PlaygroundChart } from './PlaygroundChart';
import { PretendTradeModal, type PretendDraft } from './PretendTradeModal';
import { locale, t, usd, useMessage } from '../../i18n';

interface Props {
  playground: Playground | null;
  onChange: (next: Playground | null) => void;
  /** All cash across accounts, to start with. */
  cash: number;
  demo: boolean;
  finnhubKey: string | null;
  /** A buy asked for from an idea or the buddy. */
  pick: { ticker: string; source: Source } | null;
  onPickDone: () => void;
  /** Ideas and the buddy are missing while there are no holdings. */
  onOpenIdeas?: () => void;
  /** Missing while the Ideas tab has no "How past ideas did" to show. */
  onOpenRecord?: () => void;
  onOpenBuddy?: (opener: HTMLElement) => void;
}

const CARD: React.CSSProperties = { padding: '16px 20px' };
const H2: React.CSSProperties = { margin: '0 0 8px', fontSize: '16px' };
const DIM: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };
const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '4px 16px', padding: '8px 0', borderTop: '1px solid var(--border-faint)' };
const LIST: React.CSSProperties = { margin: 0, padding: 0, listStyle: 'none' };

const signed = (v: number) => (v >= 0.005 ? '+' : '') + usd(Math.abs(v) < 0.005 ? 0 : v);
const tone = (v: number) => ({ color: v >= 0.005 ? 'var(--gain)' : v <= -0.005 ? 'var(--loss)' : 'var(--text-dim)' });
const count = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 4 });

function Start({ cash, finnhubKey, onStart }: { cash: number; finnhubKey: string | null; onStart: (next: Playground) => void }) {
  const [share, setShare] = useState(100);
  const [typed, setTyped] = useState('');
  // With little or no cash, any pretend amount can be typed instead.
  const [custom, setCustom] = useState(cash <= 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useMessage();
  const amount = Math.round((custom ? readAmount(typed) : (cash * share) / 100) * 100) / 100;
  const ready = Number.isFinite(amount) && amount > 0;

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const quote = (await updatePrices([BENCHMARK], finnhubKey)).fresh[BENCHMARK];
      if (quote) {
        onStart({ at: Date.now(), date: nyDate(quote.asOf), cash: amount, voo: quote.price, trades: [] });
        return;
      }
      setError(() => t().playground.noPrice(BENCHMARK));
    } catch (err) {
      setError(err instanceof NoKeyError ? err.text : () => t().errors.quotesFailed);
    }
    setBusy(false);
  }

  return (
    <form className="card" style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: '12px' }} onSubmit={start}>
      <h2 style={{ ...H2, margin: 0 }}>{t().playground.startTitle}</h2>
      <p style={{ margin: 0 }}>{t().playground.startText}</p>
      {cash > 0 && (
        <div role="group" aria-label={t().playground.startTitle} className="segmented" style={{ alignSelf: 'flex-start', maxWidth: '100%', border: '1px solid var(--border)' }}>
          {[false, true].map(c => (
            <button key={String(c)} type="button" aria-pressed={custom === c} onClick={() => setCustom(c)} style={{ flex: '1 1 auto', minWidth: 0, whiteSpace: 'normal' }}>
              {c ? t().playground.customAmount : t().playground.shareOfCash}
            </button>
          ))}
        </div>
      )}
      {!custom ? (
        <label>
          <span className="field-label">{t().playground.startShare(share, usd(amount), usd(cash))}</span>
          <input type="range" min={5} max={100} step={5} value={share} onChange={e => setShare(Number(e.target.value))} style={{ width: '100%', maxWidth: '420px', minHeight: '40px', accentColor: 'var(--pretend)' }} />
        </label>
      ) : (
        <label>
          <span className="field-label">{cash > 0 ? t().playground.startCustom : t().playground.startAmount}</span>
          <input className="field" inputMode="decimal" value={typed} onChange={e => setTyped(e.target.value)} style={{ maxWidth: '240px' }} />
        </label>
      )}
      {custom && typed.trim() && !ready && <p role="alert" style={{ margin: 0, color: 'var(--loss)', fontSize: '13px' }}>{t().playground.refused.amount}</p>}
      {error && <p role="alert" style={{ margin: 0, color: 'var(--loss)', fontSize: '13px' }}>{error}</p>}
      <button type="submit" className="btn btn-pretend" disabled={!ready || busy} style={{ alignSelf: 'flex-start' }}>{busy ? t().common.loading : t().playground.start}</button>
    </form>
  );
}

function Results({ playground, finnhubKey, onTrade, onReset }: { playground: Playground; finnhubKey: string | null; onTrade: (draft: PretendDraft) => void; onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const { cache, loading, error, refresh } = usePlaygroundPrices([BENCHMARK, ...playground.trades.map(x => x.ticker)], finnhubKey, playground.date);
  const { lines, cash, value, gain, bySource } = summarize(playground, cache);
  const points = series(playground, cache);
  const stats = [
    { label: t().playground.value, text: usd(value) },
    { label: t().playground.cash, text: usd(cash) },
    { label: t().holdings.gainLoss, text: `${signed(gain)} (${((gain / playground.cash) * 100).toFixed(2)}%)`, style: tone(gain) },
  ];

  return (
    <>
      <section className="card pretend" style={CARD}>
        <dl style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 36px', margin: 0 }}>
          {stats.map(s => (
            <div key={s.label}>
              <dt style={DIM}>{s.label}</dt>
              <dd style={{ margin: 0, fontSize: '22px', fontWeight: 700, ...s.style }}>{s.text}</dd>
            </div>
          ))}
        </dl>
        <p style={{ ...DIM, margin: '10px 0' }}>{t().playground.startedWith(usd(playground.cash), playground.date)}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button className="btn btn-pretend" onClick={() => onTrade({ ticker: '', source: 'own', side: 'buy' })}>{t().playground.buy}</button>
          <button
            className="btn"
            disabled={lines.length === 0}
            title={lines.length === 0 ? t().playground.nothingToSell : undefined}
            onClick={() => onTrade({ ticker: lines[0].ticker, source: lines[0].source, side: 'sell', choices: lines })}
          >
            {t().playground.tradeTitle.sell}
          </button>
          <button className="btn" disabled={loading} onClick={refresh}>{loading ? t().header.refreshing : t().common.refresh}</button>
        </div>
        {error && <p role="alert" style={{ ...DIM, color: 'var(--loss)', marginTop: '8px' }}>{error}</p>}
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().sections.holdings}</h2>
        {lines.length === 0 ? <p style={DIM}>{t().playground.noHoldings}</p> : (
          <ul aria-label={t().playground.holdingsList} style={LIST}>
            {lines.map(l => (
              <li key={`${l.ticker}|${l.source}`} style={ROW}>
                <div style={{ flex: '1 1 140px', minWidth: 0 }}>
                  <strong>{l.ticker}</strong> <span className="chip pretend">{t().playground.source[l.source]}</span>
                  <div style={DIM}>{t().holdings.sharesCount(l.shares, count(l.shares))} · {t().playground.priceOn(usd(l.price), l.date)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{usd(l.value)}</strong>
                  <div style={{ fontSize: '13px', ...tone(l.gain) }}>{signed(l.gain)}</div>
                </div>
                <button className="btn btn-sm" aria-label={t().playground.sellOf(l.ticker)} onClick={() => onTrade({ ticker: l.ticker, source: l.source, side: 'sell' })}>{t().common.sell}</button>
              </li>
            ))}
          </ul>
        )}
        {bySource.length > 0 && (
          <>
            <h3 style={{ margin: '16px 0 4px', fontSize: '14px' }}>{t().playground.bySource}</h3>
            <ul style={LIST}>
              {bySource.map(s => (
                <li key={s.source} style={ROW}><span>{t().playground.source[s.source]}</span><strong style={tone(s.gain)}>{signed(s.gain)}</strong></li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().playground.chartTitle(BENCHMARK)}</h2>
        {points.length > 0 ? <PlaygroundChart points={points} /> : <p style={DIM}>{loading ? t().common.loading : t().playground.noChart}</p>}
      </section>

      {playground.trades.length > 0 && (
        <section className="card" style={CARD}>
          <h2 style={H2}>{t().playground.history}</h2>
          <ul style={LIST}>
            {[...playground.trades].reverse().map((x, i) => (
              <li key={i} style={ROW}>
                <span>{t().playground.traded(x.shares > 0, count(Math.abs(x.shares)), Math.abs(x.shares), x.ticker, usd(x.price))}</span>
                <span style={DIM}>{x.date} · {t().playground.source[x.source]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setConfirming(true)}>{t().playground.startOver}</button>
      {confirming && (
        <Modal title={t().playground.startOver} className="pretend" onClose={() => setConfirming(false)}>
          <p style={{ marginTop: 0 }}>{t().playground.startOverAsk}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button className="btn btn-danger" onClick={onReset}>{t().playground.startOver}</button>
            <button className="btn" onClick={() => setConfirming(false)}>{t().common.cancel}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PlaygroundView({ playground, onChange, cash, demo, finnhubKey, pick, onPickDone, onOpenIdeas, onOpenRecord, onOpenBuddy }: Props) {
  const [draft, setDraft] = useState<PretendDraft | null>(null);
  const open: PretendDraft | null = pick ? { ...pick, side: 'buy' } : draft;

  return (
    <>
      <section className="card pretend" style={{ ...CARD, background: 'var(--pretend-dim)' }}>
        <p style={{ margin: 0, fontWeight: 700, color: 'var(--pretend)' }}>{t().playground.banner}</p>
        {demo && <p style={{ ...DIM, color: 'var(--text)' }}>{t().playground.sample}</p>}
        {pick && !playground && <p style={{ ...DIM, color: 'var(--text)' }}>{t().playground.startFirst(pick.ticker)}</p>}
      </section>

      {playground
        ? <Results playground={playground} finnhubKey={finnhubKey} onTrade={setDraft} onReset={() => onChange(null)} />
        : <Start cash={cash} finnhubKey={finnhubKey} onStart={onChange} />}

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().playground.aboutTitle}</h2>
        <ul style={{ margin: '0 0 12px', paddingLeft: '1.2em', listStyle: 'disc', fontSize: '13px' }}>
          {t().playground.about.map(line => <li key={line}>{line}</li>)}
        </ul>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {onOpenIdeas && <button className="btn" onClick={onOpenIdeas}>{t().playground.toIdeas}</button>}
          {onOpenRecord && <button className="btn" onClick={onOpenRecord}>{t().ideaRecord.title}</button>}
          {onOpenBuddy && <button className="btn" onClick={e => onOpenBuddy(e.currentTarget)}>{t().playground.toBuddy}</button>}
        </div>
      </section>

      {open && playground && (
        <PretendTradeModal
          key={`${open.ticker}|${open.source}|${open.side}`}
          draft={open}
          playground={playground}
          finnhubKey={finnhubKey}
          onSave={onChange}
          onClose={() => { setDraft(null); onPickDone(); }}
        />
      )}
    </>
  );
}
