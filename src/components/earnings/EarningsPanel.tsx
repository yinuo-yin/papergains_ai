import { Fragment, useMemo, useState } from 'react';
import type { HoldingBucket, Position, TickerEarnings } from '../../types';
import {
  localISODate, daysBetween, formatEps, formatPct,
  beatRecord, consensusScore, consensusRating, surprisePct,
} from '../../engine/earnings';
import { earningsVerdict, SURPRISE_NOTE } from '../../engine/verdict';
import { CompanySnapshot } from './CompanySnapshot';
import { EpsHistoryChart } from './EpsHistoryChart';
import { AnalystMix } from './AnalystMix';
import { Icon } from '../ui/Icon';
import { Tooltip } from '../ui/Tooltip';
import { Section } from '../ui/Section';
import { decisionFor } from '../watchlist/decisions';
import { locale, localRevenue, t } from '../../i18n';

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
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function timeAgo(ms: number): string {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 60) return t().earnings.minutesAgo(mins);
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return t().earnings.hoursAgo(hrs);
  return t().earnings.daysAgo(Math.round(hrs / 24));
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
  const daysTo = (s: string) => (entries[s]?.next ? daysBetween(today, entries[s].next!.date) : null);
  const soonCount = tickers.filter(s => daysTo(s) != null && daysTo(s)! <= earningsWindowDays).length;
  const hasAnyData = Object.keys(entries).length > 0;

  return (
    <>
    <Section
      id="earnings"
      meta={<>
        {t().earnings.stocks(tickers.length)}
        {soonCount > 0 && <span style={{ color: 'var(--warn)', fontWeight: 600 }}> · {t().earnings.reportingSoon(soonCount, earningsWindowDays)}</span>}
      </>}
      actions={<>
        <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
          {progress ? t().earnings.progress(progress.done, progress.total) : lastUpdated ? t().earnings.updated(timeAgo(lastUpdated)) : ''}
        </span>
        <button
          onClick={e => onRefresh(e.shiftKey)}
          disabled={loading || !hasApiKey}
          title={hasApiKey ? t().earnings.refreshTitle : t().earnings.needKey}
          className="btn btn-sm"
        >
          <Icon name="refresh" size={14} />{t().common.refresh}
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
            {t().common.retry}
          </button>
        </div>
      )}

      {tickers.length === 0 ? (
        <p style={{ padding: '12px 20px 20px', margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>
          {t().earnings.noStocks}
        </p>
      ) : !hasAnyData && !loading ? (
        <p style={{ padding: '12px 20px 20px', margin: 0, fontSize: '14px', color: 'var(--text-dim)' }}>
          {hasApiKey ? t().earnings.noData : t().earnings.needKeyToLoad}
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
        {t().earnings.source}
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
      meta={t().earnings.watchingMeta(watch.tickers.length)}
      actions={watch.progress && <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{t().earnings.progress(watch.progress.done, watch.progress.total)}</span>}
    >
      {watch.error && (
        <div style={{ padding: '10px 20px', fontSize: '13px', color: 'var(--loss)', background: 'var(--loss-dim)', borderBottom: '1px solid var(--border)' }}>
          {watch.error}
          <button
            onClick={watch.onRetry}
            className="btn btn-sm" style={{ marginLeft: '10px' }}
          >
            {t().common.retry}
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
          {watch.loading ? t().earnings.watchLoading : t().earnings.watchNoData}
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
      .map(s => ({ ticker: s, e: entries[s], days: entries[s]?.next ? daysBetween(today, entries[s].next!.date) : null }))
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
            <th className="left">{t().earnings.ticker}</th>
            {weightOf && <th>{t().earnings.weight}</th>}
            <th className="left">{t().earnings.nextReport}</th>
            <th>{t().earnings.in}</th>
            <th>{t().earnings.epsEst}</th>
            <th>{t().earnings.revenueEst}</th>
            <th>{t().earnings.lastFour}</th>
            <th className="left">{t().earnings.latest}</th>
            <th>{t().earnings.analysts}</th>
            <th><span className="sr-only">{t().earnings.details}</span></th>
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
                  {weightOf && <td data-label={t().earnings.weight}>{pos ? `${pos.weightPct.toFixed(1)}%` : '—'}</td>}
                  <td data-label={t().earnings.nextReport} className="left" style={{ whiteSpace: 'nowrap' }}>
                    {e?.next ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{formatDate(e.next.date)}</span>
                        <span style={{ color: 'var(--text-dim)', fontSize: '12.5px' }}> · {t().earnings.hour[e.next.hour ?? 'tba']}</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--text-dim)' }}>{e ? t().earnings.notScheduled : '—'}</span>
                    )}
                  </td>
                  <td data-label={t().earnings.in}>
                    {days == null ? '—' : (
                      <span style={soon ? { color: 'var(--warn)', fontWeight: 500 } : undefined}>
                        {days === 0 ? t().earnings.todayLower : t().earnings.days(days)}
                      </span>
                    )}
                  </td>
                  <td data-label={t().earnings.epsEst}>{formatEps(e?.next?.epsEstimate ?? null)}</td>
                  <td data-label={t().earnings.revenueEst}>{localRevenue(e?.next?.revenueEstimate ?? null)}</td>
                  <td data-label={t().earnings.lastFour}>
                    {e && e.history.length > 0 ? <BeatDots history={e.history} /> : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                    {rec && rec.total > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: 2 }}>{t().earnings.beats(rec.beats, rec.total)}</div>
                    )}
                  </td>
                  <td data-label={t().earnings.latest} className="left">{verdict?.short ?? <span style={{ color: 'var(--text-dim)' }}>—</span>}</td>
                  <td data-label={t().earnings.analysts} style={{ whiteSpace: 'nowrap' }}>
                    {score != null ? (
                      <>
                        <span style={{ color: 'var(--text-bright)' }}>{t().earnings.ratings[consensusRating(score)]}</span>
                        <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}> {score.toFixed(1)}</span>
                      </>
                    ) : <span style={{ color: 'var(--text-dim)' }}>—</span>}
                  </td>
                  <td className="toggle">
                    <button className="icon-btn" aria-expanded={isOpen} aria-label={t().earnings.detailsFor(ticker)} onClick={ev => { ev.stopPropagation(); setExpanded(isOpen ? null : ticker); }}>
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
    <Tooltip text={quarters.map(q => t().earnings.dot(q.quarter, q.year, formatEps(q.actual), formatEps(q.estimate), formatPct(q.surprisePct))).join('\n')}>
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
        <SectionLabel>{t().earnings.latestQuarter}</SectionLabel>
        <p style={{ margin: 0 }}>{verdict.detail}</p>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-dim)' }}>{SURPRISE_NOTE}</p>
      </div>
    )}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '28px' }}>
      <div>
        <SectionLabel>{t().earnings.epsVsConsensus}</SectionLabel>
        <EpsHistoryChart history={e.history.slice(-4)} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div>
          <SectionLabel>{t().earnings.analystRatings}</SectionLabel>
          <AnalystMix trends={e.analyst} />
        </div>
        {last && last.epsActual != null && (
          <div>
            <SectionLabel>{t().earnings.lastReport(formatDate(last.date))}</SectionLabel>
            <table style={{ fontSize: '13px', borderCollapse: 'collapse' }}>
              <tbody>
                <ResultRow label={t().earnings.eps} actual={formatEps(last.epsActual)} est={formatEps(last.epsEstimate)} pct={surprisePct(last.epsActual, last.epsEstimate)} />
                <ResultRow label={t().earnings.revenue} actual={localRevenue(last.revenueActual)} est={localRevenue(last.revenueEstimate)} pct={surprisePct(last.revenueActual, last.revenueEstimate)} />
              </tbody>
            </table>
          </div>
        )}
        {!hasRevenue && (
          <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-dim)', whiteSpace: 'normal' }}>
            {t().earnings.noRevenue}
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
      <td style={{ padding: '2px 8px', color: 'var(--text-dim)' }}>{t().earnings.vs(est)}</td>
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
