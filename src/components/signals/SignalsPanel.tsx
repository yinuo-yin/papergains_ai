import { useState } from 'react';
import type { Position, PositionSignal, SignalConfig, HoldingBucket, AssetType } from '../../types';
import { CHASE_COLORS } from '../../types';
import { SignalConfigPanel } from './SignalConfigPanel';
import { decisions } from '../watchlist/decisions';
import { Icon } from '../ui/Icon';
import { Tooltip } from '../ui/Tooltip';
import { Section } from '../ui/Section';
import { signalTone } from './signalTone';
import { assetTypeName, t, tierName } from '../../i18n';

const ELIGIBLE_ASSET_TYPES: AssetType[] = ['stock', 'etf', 'etf_broad', 'commodity', 'crypto', 'thematic_basket'];

function localHighTooltip(config: SignalConfig): string {
  const months = (config.refLookbackDays / 21).toFixed(0);
  const spikeGuardPct = ((config.spikeGuardMult - 1) * 100).toFixed(0);
  return t().signals.localHighTip(config.refLookbackDays, months, config.refExcludeRecentDays, spikeGuardPct, config.spikeGuardSmaDays);
}

// ── Signal badge (with tooltip explanation) ───────────────────────────────────

export function SignalBadge({ sig, config }: { sig: PositionSignal; config: SignalConfig }) {
  if (sig.chase === 'high_into_earnings') {
    return (
      <Tooltip text={t().signals.highEarningsTip(config.earningsWindowDays)}>
        <span className="chip" style={signalTone(CHASE_COLORS.highIntoEarnings)}>
          {t().signals.highEarnings}
        </span>
      </Tooltip>
    );
  }
  if (sig.chase === 'near_high') {
    return (
      <Tooltip text={t().signals.nearHighTip((config.chaseProximity * 100).toFixed(0))}>
        <span className="chip" style={signalTone(CHASE_COLORS.nearHigh)}>
          {t().signals.nearHigh}
        </span>
      </Tooltip>
    );
  }
  const tier = config.drawdownTiers.find(d => d.label === sig.drawdownState);
  const color = tier?.color ?? '#C2392B';
  const tipText = tier
    ? t().signals.tierTip(Math.abs(tier.threshold * 100).toFixed(0), tierName(tier.label))
    : t().signals.atTier;
  return (
    <Tooltip text={tipText}>
      <span className="chip" style={signalTone(color)}>
        ↘ {tierName(sig.drawdownState)}
      </span>
    </Tooltip>
  );
}

// ── Signal legend ─────────────────────────────────────────────────────────────

function SignalLegend({ config }: { config: SignalConfig }) {
  const sortedTiers = [...config.drawdownTiers].sort((a, b) => b.threshold - a.threshold);
  return (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
      <span style={{ fontSize: '12px', color: 'var(--text-dim)', flexShrink: 0 }}>{t().signals.legend}</span>
      <Tooltip text={t().signals.legendNearHighTip((config.chaseProximity * 100).toFixed(0))}>
        <span className="chip" style={signalTone(CHASE_COLORS.nearHigh)}>{t().signals.nearHigh}</span>
      </Tooltip>
      <Tooltip text={t().signals.legendEarningsTip(config.earningsWindowDays)}>
        <span className="chip" style={signalTone(CHASE_COLORS.highIntoEarnings)}>{t().signals.highEarnings}</span>
      </Tooltip>
      {sortedTiers.map(tier => (
        <Tooltip key={tier.label} text={t().signals.legendTierTip(Math.abs(tier.threshold * 100).toFixed(0), tierName(tier.label))}>
          <span className="chip" style={signalTone(tier.color)}>
            {t().signals.legendTier(tierName(tier.label), Math.abs(tier.threshold * 100).toFixed(0))}
          </span>
        </Tooltip>
      ))}
    </div>
  );
}

function cardAccent(sig: PositionSignal, config: SignalConfig): string {
  if (sig.chase === 'high_into_earnings') return CHASE_COLORS.highIntoEarnings;
  if (sig.chase === 'near_high') return CHASE_COLORS.nearHigh;
  const tier = config.drawdownTiers.find(d => d.label === sig.drawdownState);
  return tier?.color ?? '#C2392B';
}

// ── Eligibility gate row ──────────────────────────────────────────────────────

function Gate({ ok, label, action }: { ok: boolean; label: string; action?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '24px' }}>
      <span style={{ fontSize: '13px', color: ok ? 'var(--gain)' : 'var(--loss)', flexShrink: 0, width: '14px' }}>
        {ok ? '✓' : '✗'}
      </span>
      <span style={{ fontSize: '12.5px', color: ok ? 'var(--text)' : 'var(--text-dim)', flex: 1 }}>
        {label}
      </span>
      {action && <div style={{ flexShrink: 0 }}>{action}</div>}
    </div>
  );
}

// ── Signal card ───────────────────────────────────────────────────────────────

interface CardProps {
  pos: Position;
  sig: PositionSignal;
  config: SignalConfig;
  thesis: Record<string, boolean>;
  buckets: Record<string, HoldingBucket>;
  onSetThesis: (ticker: string, value: boolean) => void;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onSetAssetType: (ticker: string, type: AssetType) => void;
}

function SignalCard({ pos, sig, config, thesis, buckets, onSetThesis, onSetBucket, onSetAssetType }: CardProps) {
  const [expanded, setExpanded] = useState(false);
  const ticker = pos.ticker.toUpperCase();
  const thesisOk = thesis[ticker] ?? true;
  const accent = cardAccent(sig, config);
  const fill = Math.max(0, Math.min(1, 1 + sig.drawdown));
  const deepestThreshold = config.drawdownTiers.length > 0
    ? Math.min(...config.drawdownTiers.map(d => d.threshold))
    : -Infinity;

  const selectStyle: React.CSSProperties = {
    fontSize: '12.5px', background: 'var(--bg-subtle)', border: '1px solid var(--border)',
    borderRadius: '8px', padding: '3px 6px', color: 'var(--text)', cursor: 'pointer',
  };

  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderLeft: `4px solid ${accent}`, borderRadius: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Card body */}
      <div style={{ padding: '10px 12px 10px' }}>
        {/* Header row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-bright)' }}>
            {ticker}
            {sig.referenceInflated && (
              <Tooltip text={t().signals.spike}><span style={{ marginLeft: '5px', fontSize: '12px', color: 'var(--warn)' }}>⚡</span></Tooltip>
            )}
            {sig.referenceQuality !== 'full' && (
              <Tooltip text={sig.referenceQuality === 'fallback' ? t().signals.fallbackHigh : t().signals.limitedHistory}>
                <span style={{ marginLeft: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>{sig.referenceQuality === 'fallback' ? '~' : '!'}</span>
              </Tooltip>
            )}
          </span>
          <SignalBadge sig={sig} config={config} />
        </div>

        {/* Drawdown bar */}
        <div style={{ height: '6px', background: 'var(--border)', borderRadius: '3px', marginBottom: '10px' }}>
          <div style={{ width: `${fill * 100}%`, height: '100%', background: accent, borderRadius: '3px' }} />
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>
              <Tooltip text={localHighTooltip(config)}>
                <span style={{ borderBottom: '1px dotted var(--text-dim)', cursor: 'help' }}>{t().signals.localHigh}</span>
              </Tooltip>
              <span style={{ margin: '0 4px' }}>→</span>
              <span>{t().signals.current}</span>
            </div>
            <div style={{ fontSize: '14px', color: 'var(--text-bright)' }}>
              ${sig.referenceHigh.toFixed(2)}
              <span style={{ color: 'var(--text-dim)', margin: '0 5px' }}>→</span>
              ${sig.currentPrice.toFixed(2)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>{t().signals.drawdown}</div>
            <div style={{ fontSize: '14px', color: signalTone(accent).color, fontWeight: 600 }}>
              {(sig.drawdown * 100).toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Earnings inline */}
        {sig.daysToEarnings !== null && sig.daysToEarnings <= config.earningsWindowDays && (
          <div style={{ marginTop: '7px', fontSize: '12px', color: CHASE_COLORS.highIntoEarnings, fontWeight: 600 }}>
            {t().signals.earningsIn(sig.daysToEarnings, sig.earningsDate ?? '')}
          </div>
        )}
      </div>

      {/* Expand toggle */}
      <button
        onClick={() => setExpanded(v => !v)}
        aria-expanded={expanded}
        style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minHeight: '36px', padding: '0 12px', border: 0, borderTop: '1px solid var(--border-faint)', background: 'none', fontSize: '13px', color: 'var(--text-dim)', cursor: 'pointer' }}
      >
        <Icon name="down" size={14} style={{ transform: expanded ? undefined : 'rotate(-90deg)' }} />
        {t().signals.eligibility}
      </button>

      {/* Expanded gates */}
      {expanded && (
        <div style={{ padding: '10px 12px 12px', borderTop: '1px solid var(--border-faint)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <Gate ok={sig.drawdown <= deepestThreshold} label={t().signals.downOrMore(Math.abs(deepestThreshold * 100).toFixed(0))} />
          <Gate
            ok={buckets[ticker] === 'dip-buy'}
            label={t().signals.isDipBuy}
            action={
              <select value={buckets[ticker] ?? ''} onChange={e => onSetBucket(ticker, (e.target.value as HoldingBucket) || null)} style={selectStyle}>
                <option value="">{t().common.none}</option>
                {decisions().map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            }
          />
          <Gate ok={sig.cashFlowEligible} label={t().signals.cashFlow} />
          <Gate
            ok={thesisOk}
            label={t().signals.thesis}
            action={
              <button onClick={() => onSetThesis(ticker, !thesisOk)} aria-pressed={thesisOk} aria-label={t().signals.thesisFor(ticker)} className="icon-btn" style={{ minHeight: '24px', color: thesisOk ? 'var(--gain)' : 'var(--loss)' }}>
                {thesisOk ? '✓' : '✗'}
              </button>
            }
          />
          <Gate ok={!sig.referenceInflated} label={t().signals.notInflated} />

          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{t().signals.assetType}</span>
            <select value={pos.assetType} onChange={e => onSetAssetType(ticker, e.target.value as AssetType)} style={selectStyle}>
              {ELIGIBLE_ASSET_TYPES.map(type => <option key={type} value={type}>{assetTypeName(type)}</option>)}
            </select>
          </div>

          {sig.earningsDate && (
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '3px' }}>
              {t().signals.nextEarnings(sig.earningsDate, sig.daysToEarnings)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  positions: Position[];
  signals: Record<string, PositionSignal>;
  config: SignalConfig;
  thesis: Record<string, boolean>;
  buckets: Record<string, HoldingBucket>;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onRetry: () => void;
  onUpdateConfig: (cfg: SignalConfig) => void;
  onSetThesis: (ticker: string, value: boolean) => void;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onSetAssetType: (ticker: string, type: AssetType) => void;
}

export function SignalsPanel({
  positions, signals, config, thesis, buckets,
  loading, error, onRefresh, onRetry, onUpdateConfig, onSetThesis, onSetBucket, onSetAssetType,
}: Props) {
  const [showConfig, setShowConfig] = useState(false);

  const investable = positions.filter(p => p.assetType !== 'cash');

  const activeRows = investable
    .map(p => ({ pos: p, sig: signals[p.ticker.toUpperCase()] }))
    .filter((r): r is { pos: Position; sig: PositionSignal } =>
      !!r.sig && (r.sig.chase !== 'ok' || r.sig.drawdownState !== 'normal')
    )
    .sort((a, b) => a.sig.drawdown - b.sig.drawdown);

  const noHistory = investable.map(p => p.ticker).filter(ticker => signals[ticker.toUpperCase()]?.referenceQuality === 'none');

  const silentCount = investable.filter(p => {
    const sig = signals[p.ticker.toUpperCase()];
    return sig && sig.referenceQuality !== 'none' && sig.chase === 'ok' && sig.drawdownState === 'normal';
  }).length;

  const hasSignals = Object.keys(signals).length > 0;

  return (
    <Section
      id="signals"
      meta={t().signals.meta}
      actions={
        <button onClick={onRefresh} disabled={loading} className="btn btn-sm">
          <Icon name="refresh" size={14} style={{ animation: loading ? 'spin 1s linear infinite' : undefined }} />
          {loading ? t().common.loading : t().signals.refresh}
        </button>
      }
    >
      {error && (
        <div style={{ padding: '4px 20px 12px', fontSize: '13px', color: 'var(--loss)' }}>
          ⚠ {error}
          <button
            onClick={onRetry}
            className="btn btn-sm" style={{ marginLeft: '10px' }}
          >
            {t().common.retry}
          </button>
        </div>
      )}

      {!hasSignals && !loading && (
        <div style={{ padding: '16px 20px 28px', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
          {t().signals.notLoaded}
        </div>
      )}

      {hasSignals && activeRows.length === 0 && (silentCount > 0 || noHistory.length === 0) && (
        <div style={{ padding: '16px 20px 28px', textAlign: 'center' }}>
          <div style={{ fontSize: '14px', color: 'var(--gain)', fontWeight: 500 }}>{t().signals.none}</div>
          {silentCount > 0 && (
            <div style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--text-dim)' }}>
              {t().signals.allQuiet(silentCount)}
            </div>
          )}
        </div>
      )}

      {hasSignals && activeRows.length > 0 && (
        <div style={{ padding: '4px 20px 16px' }}>
          <SignalLegend config={config} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(270px, 100%), 1fr))', gap: '12px' }}>
            {activeRows.map(({ pos, sig }) => (
              <SignalCard
                key={pos.ticker}
                pos={pos}
                sig={sig}
                config={config}
                thesis={thesis}
                buckets={buckets}
                onSetThesis={onSetThesis}
                onSetBucket={onSetBucket}
                onSetAssetType={onSetAssetType}
              />
            ))}
          </div>
          {silentCount > 0 && (
            <p style={{ marginTop: '12px', fontSize: '12.5px', color: 'var(--text-dim)', fontStyle: 'italic' }}>
              {t().signals.hidden(silentCount)}
            </p>
          )}
        </div>
      )}

      {noHistory.length > 0 && (
        <p style={{ margin: 0, padding: '8px 20px 16px', fontSize: '13px', color: 'var(--text-dim)' }}>{t().signals.noHistory(noHistory.join(', '))}</p>
      )}

      <div style={{ borderTop: '1px solid var(--border-faint)', padding: '8px 20px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={() => setShowConfig(v => !v)}
          aria-expanded={showConfig}
          className="btn btn-sm"
        >
          {showConfig ? t().signals.hideSettings : t().signals.settings}
        </button>
      </div>

      {showConfig && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '16px 20px' }}>
          <SignalConfigPanel config={config} onUpdate={onUpdateConfig} />
        </div>
      )}
    </Section>
  );
}
