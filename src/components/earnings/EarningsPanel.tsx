import { Fragment, useMemo, useState } from 'react';
import type { HoldingBucket, Position, TickerEarnings } from '../../types';
import {
  localISODate, daysBetween, formatHour, formatEps, formatRevenue, formatPct,
  beatRecord, consensusScore, consensusLabel, surprisePct,
} from '../../engine/earnings';
import { EpsHistoryChart } from './EpsHistoryChart';
import { AnalystMix } from './AnalystMix';

/** Watched tickers (not held): their own earnings queue, shown in a separate section. */
export interface WatchEarningsView {
  tickers: string[];
  entries: Record<string, TickerEarnings>;
  names: Record<string, string | undefined>;
  loading: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  onRetry: () => void;
}

interface Props {
  positions: Position[];
  tickers: string[];
  entries: Record<string, TickerEarnings>;
  buckets: Record<string, HoldingBucket>;
  earningsWindowDays: number;
  loading: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  lastUpdated: number | null;
  hasApiKey: boolean;
  watch: WatchEarningsView;
  onRefresh: (force?: boolean) => void;
  onRetry: () => void;
}

const BUCKET_TAG: Partial<Record<HoldingBucket, { label: string; color: string }>> = {
  'dip-buy':    { label: 'dip-buy',    color: '#0D8068' },
  'add':        { label: 'add',        color: '#1A7A46' },
  'exit-watch': { label: 'exit watch', color: '#B7791F' },
};

const TH: React.CSSProperties = {
  fontSize: '0.6rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase',
  fontWeight: 400, padding: '8px 12px', textAlign: 'right', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
};
const TD: React.CSSProperties = {
  padding: '9px 12px', borderBottom: '1px solid var(--border-faint)', textAlign: 'right', verticalAlign: 'middle',
};

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function timeAgo(ms: number): string {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function EarningsPanel({
  positions, tickers, entries, buckets, earningsWindowDays,
  loading, progress, error, lastUpdated, hasApiKey, watch, onRefresh, onRetry,
}: Props) {
  const weightOf = useMemo(() => {
    const m: Record<string, Position> = {};
    for (const p of positions) m[p.ticker.toUpperCase()] = p;
    return m;
  }, [positions]);

  const today = localISODate();
  const daysTo = (t: string) => (entries[t]?.next ? daysBetween(today, entries[t].next!.date) : null);
  const soonCount = tickers.filter(t => daysTo(t) != null && daysTo(t)! <= earningsWindowDays).length;
  const hasAnyData = Object.keys(entries).length > 0;

  return (
    <>
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Earnings & consensus · {tickers.length} stocks
          {soonCount > 0 && <span style={{ marginLeft: '8px', color: '#B7791F' }}>· {soonCount} reporting within {earningsWindowDays}d</span>}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
            {progress ? `Loading ${progress.done}/${progress.total}…` : lastUpdated ? `Updated ${timeAgo(lastUpdated)}` : ''}
          </span>
          <button
            onClick={e => onRefresh(e.shiftKey)}
            disabled={loading || !hasApiKey}
            title={hasApiKey ? 'Fetch anything out of date (Shift-click to re-fetch everything)' : 'Add a Finnhub key first'}
            style={{ fontSize: '0.72rem', color: 'var(--accent)', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', cursor: loading || !hasApiKey ? 'default' : 'pointer', opacity: loading || !hasApiKey ? 0.5 : 1 }}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '8px 16px', fontSize: '0.75rem', color: 'var(--loss)', background: 'var(--loss-dim)', borderBottom: '1px solid var(--border)' }}>
          {error}
          <button
            onClick={onRetry}
            style={{ marginLeft: '10px', fontSize: '0.7rem', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: '4px', cursor: 'pointer', padding: '1px 8px' }}
          >
            Retry
          </button>
        </div>
      )}

      {tickers.length === 0 ? (
        <p style={{ padding: '20px 16px', margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          No individual stocks in this view. ETFs, funds and cash don't report earnings.
        </p>
      ) : !hasAnyData && !loading ? (
        <p style={{ padding: '20px 16px', margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          {hasApiKey ? 'No earnings data yet. Use ↻ Refresh to load dates, consensus and EPS history.' : 'Add your Finnhub API key (↻ Refresh in the header) to load earnings data.'}
        </p>
      ) : (
        <EarningsTable
          tickers={tickers}
          entries={entries}
          nameOf={t => weightOf[t]?.name}
          weightOf={weightOf}
          buckets={buckets}
          earningsWindowDays={earningsWindowDays}
        />
      )}

      <p style={{ padding: '10px 16px', margin: 0, fontSize: '0.65rem', color: 'var(--text-dim)', borderTop: '1px solid var(--border-faint)' }}>
        Source: Finnhub free tier. Consensus is for the upcoming quarter only; EPS history covers the last 4 quarters. Dates refresh daily, history and ratings weekly.
      </p>
    </div>
    {watch.tickers.length > 0 && <WatchingSection watch={watch} buckets={buckets} earningsWindowDays={earningsWindowDays} />}
    </>
  );
}

function WatchingSection({ watch, buckets, earningsWindowDays }: { watch: WatchEarningsView; buckets: Record<string, HoldingBucket>; earningsWindowDays: number }) {
  const hasData = watch.tickers.some(t => watch.entries[t]);
  return (
    <div style={{ marginTop: '16px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Watching · {watch.tickers.length} {watch.tickers.length === 1 ? 'ticker' : 'tickers'} · not part of your portfolio
        </span>
        <span style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
          {watch.progress ? `Loading ${watch.progress.done}/${watch.progress.total}…` : ''}
        </span>
      </div>
      {watch.error && (
        <div style={{ padding: '8px 16px', fontSize: '0.75rem', color: 'var(--loss)', background: 'var(--loss-dim)', borderBottom: '1px solid var(--border)' }}>
          {watch.error}
          <button
            onClick={watch.onRetry}
            style={{ marginLeft: '10px', fontSize: '0.7rem', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: '4px', cursor: 'pointer', padding: '1px 8px' }}
          >
            Retry
          </button>
        </div>
      )}
      {hasData ? (
        <EarningsTable
          tickers={watch.tickers}
          entries={watch.entries}
          nameOf={t => watch.names[t]}
          buckets={buckets}
          earningsWindowDays={earningsWindowDays}
        />
      ) : (
        <p style={{ padding: '20px 16px', margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          {watch.loading ? 'Loading earnings dates for your watched tickers…' : 'No earnings data yet for your watched tickers.'}
        </p>
      )}
    </div>
  );
}

interface TableProps {
  tickers: string[];
  entries: Record<string, TickerEarnings>;
  nameOf: (ticker: string) => string | undefined;
  weightOf?: Record<string, Position>;   // held positions only; watched tickers have no weight
  buckets: Record<string, HoldingBucket>;
  earningsWindowDays: number;
}

function EarningsTable({ tickers, entries, nameOf, weightOf, buckets, earningsWindowDays }: TableProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const today = localISODate();

  const rows = useMemo(() => {
    return tickers
      .map(t => ({ ticker: t, e: entries[t], days: entries[t]?.next ? daysBetween(today, entries[t].next!.date) : null }))
      .sort((a, b) => {
        if (a.days == null && b.days == null) return a.ticker.localeCompare(b.ticker);
        if (a.days == null) return 1;
        if (b.days == null) return -1;
        return a.days - b.days;
      });
  }, [tickers, entries, today]);

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
        <thead>
          <tr>
            <th style={{ ...TH, textAlign: 'left' }}>Ticker</th>
            {weightOf && <th style={TH}>Weight</th>}
            <th style={{ ...TH, textAlign: 'left' }}>Next report</th>
            <th style={TH}>In</th>
            <th style={TH}>EPS est.</th>
            <th style={TH}>Revenue est.</th>
            <th style={TH}>Last 4 qtrs</th>
            <th style={TH}>Analysts</th>
            <th style={{ ...TH, width: 24 }} />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ ticker, e, days }) => {
            const pos = weightOf?.[ticker];
            const tag = BUCKET_TAG[buckets[ticker]];
            const rec = e ? beatRecord(e.history) : null;
            const score = e?.analyst[0] ? consensusScore(e.analyst[0]) : null;
            const soon = days != null && days <= earningsWindowDays;
            const isOpen = expanded === ticker;
            return (
              <Fragment key={ticker}>
                <tr
                  onClick={() => setExpanded(isOpen ? null : ticker)}
                  style={{ cursor: 'pointer', background: isOpen ? 'var(--bg-elevated)' : 'transparent' }}
                >
                  <td style={{ ...TD, textAlign: 'left' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: 'var(--text-bright)' }}>{ticker}</span>
                    {tag && (
                      <span style={{ marginLeft: 6, fontSize: '0.6rem', padding: '1px 6px', borderRadius: '10px', color: tag.color, border: `1px solid ${tag.color}55`, background: `${tag.color}12` }}>
                        {tag.label}
                      </span>
                    )}
                    {nameOf(ticker) && <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: 2 }}>{nameOf(ticker)}</div>}
                  </td>
                  {weightOf && <td style={TD} className="num">{pos ? `${pos.weightPct.toFixed(1)}%` : '—'}</td>}
                  <td style={{ ...TD, textAlign: 'left', whiteSpace: 'nowrap' }}>
                    {e?.next ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{formatDate(e.next.date)}</span>
                        <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}> · {formatHour(e.next.hour)}</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--text-dim)' }}>{e ? 'Not scheduled yet' : '—'}</span>
                    )}
                  </td>
                  <td style={TD} className="num">
                    {days == null ? '—' : (
                      <span style={soon ? { color: '#B7791F', fontWeight: 500 } : undefined}>
                        {days === 0 ? 'today' : `${days}d`}
                      </span>
                    )}
                  </td>
                  <td style={TD} className="num">{formatEps(e?.next?.epsEstimate ?? null)}</td>
                  <td style={TD} className="num">{formatRevenue(e?.next?.revenueEstimate ?? null)}</td>
                  <td style={TD}>
                    {e && e.history.length > 0 ? <BeatDots history={e.history} /> : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                    {rec && rec.total > 0 && (
                      <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', marginTop: 2 }}>{rec.beats}/{rec.total} beats</div>
                    )}
                  </td>
                  <td style={{ ...TD, whiteSpace: 'nowrap' }}>
                    {score != null ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{consensusLabel(score)}</span>
                        <span className="num" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}> {score.toFixed(1)}</span>
                      </>
                    ) : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                  </td>
                  <td style={{ ...TD, color: 'var(--text-dim)', fontSize: '0.7rem' }}>{isOpen ? '▾' : '▸'}</td>
                </tr>
                {isOpen && e && (
                  <tr>
                    <td colSpan={weightOf ? 9 : 8} style={{ padding: '16px 20px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)' }}>
                      <TickerDetail e={e} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BeatDots({ history }: { history: TickerEarnings['history'] }) {
  return (
    <span style={{ display: 'inline-flex', gap: 3 }}>
      {history.slice(-4).map(q => {
        const s = q.surprisePct;
        const color = s == null ? 'var(--border)' : s >= 0 ? 'var(--gain)' : 'var(--loss)';
        return (
          <span
            key={q.period}
            title={`Q${q.quarter} ${q.year}: ${formatEps(q.actual)} vs ${formatEps(q.estimate)} (${formatPct(s)})`}
            style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }}
          />
        );
      })}
    </span>
  );
}

function TickerDetail({ e }: { e: TickerEarnings }) {
  const last = e.last;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1.3fr) minmax(240px, 1fr)', gap: '28px' }}>
      <div>
        <SectionLabel>EPS: reported vs consensus</SectionLabel>
        <EpsHistoryChart history={e.history.slice(-4)} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div>
          <SectionLabel>Analyst ratings</SectionLabel>
          <AnalystMix trends={e.analyst} />
        </div>
        {last && last.epsActual != null && (
          <div>
            <SectionLabel>Last report · {formatDate(last.date)}</SectionLabel>
            <table style={{ fontSize: '0.75rem', borderCollapse: 'collapse' }}>
              <tbody>
                <ResultRow label="EPS" actual={formatEps(last.epsActual)} est={formatEps(last.epsEstimate)} pct={surprisePct(last.epsActual, last.epsEstimate)} />
                <ResultRow label="Revenue" actual={formatRevenue(last.revenueActual)} est={formatRevenue(last.revenueEstimate)} pct={surprisePct(last.revenueActual, last.revenueEstimate)} />
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultRow({ label, actual, est, pct }: { label: string; actual: string; est: string; pct: number | null }) {
  return (
    <tr>
      <td style={{ padding: '2px 12px 2px 0', color: 'var(--text-dim)' }}>{label}</td>
      <td className="num" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>{actual}</td>
      <td style={{ padding: '2px 8px', color: 'var(--text-dim)' }}>vs {est}</td>
      <td className="num" style={{ padding: '2px 0', fontSize: '0.75rem', color: pct == null ? 'var(--text-dim)' : pct >= 0 ? 'var(--gain)' : 'var(--loss)' }}>{formatPct(pct)}</td>
    </tr>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '8px' }}>
      {children}
    </div>
  );
}
