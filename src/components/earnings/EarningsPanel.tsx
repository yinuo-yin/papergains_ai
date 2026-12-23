import { Fragment, useMemo, useState } from 'react';
import type { HoldingBucket, Position, TickerEarnings } from '../../types';
import {
  localISODate, daysBetween, formatHour, formatEps, formatRevenue, formatPct,
  beatRecord, consensusScore, consensusLabel, surprisePct,
} from '../../engine/earnings';
import { earningsVerdict, SURPRISE_NOTE } from '../../engine/verdict';
import { CompanySnapshot } from './CompanySnapshot';
import { EpsHistoryChart } from './EpsHistoryChart';
import { AnalystMix } from './AnalystMix';
import { Icon } from '../ui/Icon';
import { Tooltip } from '../ui/Tooltip';
import { Section } from '../ui/Section';
import { decisionFor } from '../watchlist/decisions';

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
  finnhubKey: string | null;
  watch: WatchEarningsView;
  onRefresh: (force?: boolean) => void;
  onRetry: () => void;
}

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
  loading, progress, error, lastUpdated, hasApiKey, finnhubKey, watch, onRefresh, onRetry,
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
    <Section
      id="earnings"
      meta={<>
        {tickers.length} stocks
        {soonCount > 0 && <span style={{ color: 'var(--warn)', fontWeight: 600 }}> · {soonCount} reporting within {earningsWindowDays}d</span>}
      </>}
      actions={<>
        <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
          {progress ? `Loading ${progress.done}/${progress.total}…` : lastUpdated ? `Updated ${timeAgo(lastUpdated)}` : ''}
        </span>
        <button
          onClick={e => onRefresh(e.shiftKey)}
          disabled={loading || !hasApiKey}
          title={hasApiKey ? 'Fetch anything out of date (Shift-click to re-fetch everything)' : 'Add a Finnhub key first'}
          className="btn btn-sm"
        >
          <Icon name="refresh" size={14} />Refresh
        </button>
      </>}
    >
      {error && (
        <div style={{ padding: '10px 20px', fontSize: '13px', color: 'var(--loss)', background: 'var(--loss-dim)', borderBottom: '1px solid var(--border)' }}>
          {error}
          <button
            onClick={onRetry}
            className="btn btn-sm" style={{ marginLeft: '10px' }}
          >
            Retry
          </button>
        </div>
      )}

      {tickers.length === 0 ? (
        <p style={{ padding: '12px 20px 20px', margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>
          No individual stocks in this view. ETFs, funds and cash don't report earnings.
        </p>
      ) : !hasAnyData && !loading ? (
        <p style={{ padding: '12px 20px 20px', margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>
          {hasApiKey ? 'No earnings data yet. Use Refresh to load dates, consensus and EPS history.' : 'Add your Finnhub API key (Add quotes key in the header) to load earnings data.'}
        </p>
      ) : (
        <EarningsTable
          tickers={tickers}
          entries={entries}
          nameOf={t => weightOf[t]?.name}
          weightOf={weightOf}
          buckets={buckets}
          earningsWindowDays={earningsWindowDays}
          finnhubKey={finnhubKey}
        />
      )}

      <p style={{ padding: '12px 20px', margin: 0, fontSize: '12px', color: 'var(--text-dim)', borderTop: '1px solid var(--border-faint)' }}>
        Source: Finnhub free tier. Consensus is for the upcoming quarter only; EPS history covers the last 4 quarters. Dates refresh daily, history and ratings weekly.
      </p>
    </Section>
    {watch.tickers.length > 0 && <WatchingSection watch={watch} buckets={buckets} earningsWindowDays={earningsWindowDays} finnhubKey={finnhubKey} />}
    </>
  );
}

function WatchingSection({ watch, buckets, earningsWindowDays, finnhubKey }: { watch: WatchEarningsView; buckets: Record<string, HoldingBucket>; earningsWindowDays: number; finnhubKey: string | null }) {
  const hasData = watch.tickers.some(t => watch.entries[t]);
  return (
    <Section
      id="earnings-watching"
      meta={`${watch.tickers.length} ${watch.tickers.length === 1 ? 'ticker' : 'tickers'} · not part of your portfolio`}
      actions={watch.progress && <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Loading {watch.progress.done}/{watch.progress.total}…</span>}
    >
      {watch.error && (
        <div style={{ padding: '10px 20px', fontSize: '13px', color: 'var(--loss)', background: 'var(--loss-dim)', borderBottom: '1px solid var(--border)' }}>
          {watch.error}
          <button
            onClick={watch.onRetry}
            className="btn btn-sm" style={{ marginLeft: '10px' }}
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
          finnhubKey={finnhubKey}
        />
      ) : (
        <p style={{ padding: '12px 20px 20px', margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>
          {watch.loading ? 'Loading earnings dates for your watched tickers…' : 'No earnings data yet for your watched tickers.'}
        </p>
      )}
    </Section>
  );
}

interface TableProps {
  tickers: string[];
  entries: Record<string, TickerEarnings>;
  nameOf: (ticker: string) => string | undefined;
  weightOf?: Record<string, Position>;   // held positions only; watched tickers have no weight
  buckets: Record<string, HoldingBucket>;
  earningsWindowDays: number;
  finnhubKey: string | null;
}

function EarningsTable({ tickers, entries, nameOf, weightOf, buckets, earningsWindowDays, finnhubKey }: TableProps) {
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
    <div style={{ position: 'relative', overflowX: 'auto', containerType: 'inline-size' }}>
      <table className="data-table stack-table">
        <thead>
          <tr>
            <th className="left">Ticker</th>
            {weightOf && <th>Weight</th>}
            <th className="left">Next report</th>
            <th>In</th>
            <th>EPS est.</th>
            <th>Revenue est.</th>
            <th>Last 4 qtrs</th>
            <th className="left">Latest result</th>
            <th>Analysts</th>
            <th><span className="sr-only">Details</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ ticker, e, days }) => {
            const pos = weightOf?.[ticker];
            const tag = buckets[ticker] !== 'hold' && decisionFor(buckets[ticker]);
            const rec = e ? beatRecord(e.history) : null;
            const verdict = e ? earningsVerdict(e.history) : null;
            const score = e?.analyst[0] ? consensusScore(e.analyst[0]) : null;
            const soon = days != null && days <= earningsWindowDays;
            const isOpen = expanded === ticker;
            return (
              <Fragment key={ticker}>
                <tr
                  onClick={() => setExpanded(isOpen ? null : ticker)}
                  style={{ cursor: 'pointer', background: isOpen ? 'var(--bg-elevated)' : 'transparent' }}
                >
                  <td className="left">
                    <span style={{ fontWeight: 700, fontSize: '15px' }}>{ticker}</span>
                    {tag && (
                      <span className="chip" style={{ marginLeft: 6, color: tag.color, background: tag.background }}>
                        {tag.label}
                      </span>
                    )}
                    {nameOf(ticker) && <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: 2 }}>{nameOf(ticker)}</div>}
                  </td>
                  {weightOf && <td data-label="Weight">{pos ? `${pos.weightPct.toFixed(1)}%` : '—'}</td>}
                  <td data-label="Next report" className="left" style={{ whiteSpace: 'nowrap' }}>
                    {e?.next ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{formatDate(e.next.date)}</span>
                        <span style={{ color: 'var(--text-dim)', fontSize: '12.5px' }}> · {formatHour(e.next.hour)}</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--text-dim)' }}>{e ? 'Not scheduled yet' : '—'}</span>
                    )}
                  </td>
                  <td data-label="In">
                    {days == null ? '—' : (
                      <span style={soon ? { color: 'var(--warn)', fontWeight: 500 } : undefined}>
                        {days === 0 ? 'today' : `${days}d`}
                      </span>
                    )}
                  </td>
                  <td data-label="EPS est.">{formatEps(e?.next?.epsEstimate ?? null)}</td>
                  <td data-label="Revenue est.">{formatRevenue(e?.next?.revenueEstimate ?? null)}</td>
                  <td data-label="Last 4 qtrs">
                    {e && e.history.length > 0 ? <BeatDots history={e.history} /> : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                    {rec && rec.total > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: 2 }}>{rec.beats}/{rec.total} beats</div>
                    )}
                  </td>
                  <td data-label="Latest result" className="left">{verdict?.short ?? <span style={{ color: 'var(--text-dim)' }}>—</span>}</td>
                  <td data-label="Analysts" style={{ whiteSpace: 'nowrap' }}>
                    {score != null ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{consensusLabel(score)}</span>
                        <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}> {score.toFixed(1)}</span>
                      </>
                    ) : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                  </td>
                  <td className="toggle">
                    <button className="icon-btn" aria-expanded={isOpen} aria-label={`Details for ${ticker}`} onClick={ev => { ev.stopPropagation(); setExpanded(isOpen ? null : ticker); }}>
                      <Icon name="down" size={16} style={{ transform: isOpen ? undefined : 'rotate(-90deg)' }} />
                    </button>
                  </td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={weightOf ? 10 : 9} className="left" style={{ padding: '16px 20px', background: 'var(--bg-elevated)' }}>
                      {/* Stays as wide as what's visible, so it reads on a phone without scrolling the table sideways. */}
                      <div style={{ position: 'sticky', left: 20, maxWidth: 'calc(100cqw - 40px)', whiteSpace: 'normal' }}>
                        {e && <TickerDetail e={e} />}
                        <CompanySnapshot key={ticker} ticker={ticker} finnhubKey={finnhubKey} />
                      </div>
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
  const quarters = history.slice(-4);
  return (
    <Tooltip text={quarters.map(q => `Q${q.quarter} ${q.year}: ${formatEps(q.actual)} vs ${formatEps(q.estimate)} (${formatPct(q.surprisePct)})`).join('\n')}>
      <span style={{ display: 'inline-flex', gap: 3 }}>
        {quarters.map(q => {
          const s = q.surprisePct;
          const color = s == null ? 'var(--border)' : s >= 0 ? 'var(--gain)' : 'var(--loss)';
          return <span key={q.period} style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />;
        })}
      </span>
    </Tooltip>
  );
}

export function TickerDetail({ e }: { e: TickerEarnings }) {
  const last = e.last;
  const verdict = earningsVerdict(e.history);
  const hasRevenue = last?.revenueActual != null && last.revenueEstimate != null;
  return (
    <>
    {verdict && (
      <div style={{ marginBottom: '18px', whiteSpace: 'normal' }}>
        <SectionLabel>Latest quarter</SectionLabel>
        <p style={{ margin: 0 }}>{verdict.detail}</p>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-dim)' }}>{SURPRISE_NOTE}</p>
      </div>
    )}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '28px' }}>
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
            <table style={{ fontSize: '13px', borderCollapse: 'collapse' }}>
              <tbody>
                <ResultRow label="EPS" actual={formatEps(last.epsActual)} est={formatEps(last.epsEstimate)} pct={surprisePct(last.epsActual, last.epsEstimate)} />
                <ResultRow label="Revenue" actual={formatRevenue(last.revenueActual)} est={formatRevenue(last.revenueEstimate)} pct={surprisePct(last.revenueActual, last.revenueEstimate)} />
              </tbody>
            </table>
          </div>
        )}
        {!hasRevenue && (
          <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-dim)', whiteSpace: 'normal' }}>
            Revenue against estimates: not available on the free data plan, except for about 10 days after a report.
          </p>
        )}
      </div>
    </div>
    </>
  );
}

function ResultRow({ label, actual, est, pct }: { label: string; actual: string; est: string; pct: number | null }) {
  return (
    <tr>
      <td style={{ padding: '2px 12px 2px 0', color: 'var(--text-dim)' }}>{label}</td>
      <td style={{ padding: '2px 8px', fontSize: '13px' }}>{actual}</td>
      <td style={{ padding: '2px 8px', color: 'var(--text-dim)' }}>vs {est}</td>
      <td style={{ padding: '2px 0', fontSize: '13px', color: pct == null ? 'var(--text-dim)' : pct >= 0 ? 'var(--gain)' : 'var(--loss)' }}>{formatPct(pct)}</td>
    </tr>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px' }}>
      {children}
    </div>
  );
}
