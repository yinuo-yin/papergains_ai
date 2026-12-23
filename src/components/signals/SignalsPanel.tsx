import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Position, PositionSignal, SignalConfig, HoldingBucket, AssetType } from '../../types';
import { CHASE_COLORS } from '../../types';
import { SignalConfigPanel } from './SignalConfigPanel';
import { ASSET_TYPE_LABELS } from './assetTypeLabels';

import { Icon } from '../ui/Icon';
import { Section } from '../ui/Section';
import { signalTone } from './signalTone';

const ELIGIBLE_ASSET_TYPES: AssetType[] = ['stock', 'etf', 'etf_broad', 'commodity', 'crypto', 'thematic_basket'];

const BUCKET_OPTIONS: { value: HoldingBucket | ''; label: string }[] = [
  { value: '',           label: 'None' },
  { value: 'add',        label: 'Add' },
  { value: 'dip-buy',   label: 'Dip-buy' },
  { value: 'hold',       label: 'Hold' },
  { value: 'exit-watch', label: 'Exit watch' },
];

function localHighTooltip(config: SignalConfig): string {
  const months = (config.refLookbackDays / 21).toFixed(0);
  const spikeGuardPct = ((config.spikeGuardMult - 1) * 100).toFixed(0);
  return (
    `Local high: max split-adjusted close over the past ${config.refLookbackDays} trading days (~${months} months), ` +
    `excluding the last ${config.refExcludeRecentDays} day${config.refExcludeRecentDays !== 1 ? 's' : ''} so a fresh spike can't become its own baseline. ` +
    `Spike-protected: if the high was >${spikeGuardPct}% above its ${config.spikeGuardSmaDays}-day average, signals are discounted. ` +
    'Not the 52-week high.'
  );
}

// ── Tooltip (portal-based to escape overflow:hidden card containers) ──────────

function Tooltip({ children, text }: { children: React.ReactNode; text: string }) {
  const [show, setShow] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const ref = useRef<HTMLSpanElement>(null);

  function handleEnter() {
    if (ref.current) {
      const r = ref.current.getBoundingClientRect();
      setCoords({ top: r.top - 10, left: r.left + r.width / 2 });
    }
    setShow(true);
  }

  return (
    <span ref={ref} style={{ display: 'inline-block' }}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && createPortal(
        <span style={{
          position: 'fixed',
          top: coords.top,
          left: coords.left,
          transform: 'translate(-50%, -100%)',
          background: 'var(--text-bright)',
          color: '#fff',
          borderRadius: '10px',
          padding: '10px 12px',
          fontSize: '13px',
          lineHeight: 1.5,
          width: '280px',
          zIndex: 9999,
          pointerEvents: 'none',
          boxShadow: 'var(--shadow)',
          whiteSpace: 'normal',
          textAlign: 'left',
        }}>
          {text}
        </span>,
        document.body,
      )}
    </span>
  );
}

// ── Signal badge (with tooltip explanation) ───────────────────────────────────

export function SignalBadge({ sig, config }: { sig: PositionSignal; config: SignalConfig }) {
  if (sig.chase === 'high_into_earnings') {
    return (
      <Tooltip text={`Near its 6-month local high AND earnings within ${config.earningsWindowDays} days — two sources of near-term risk. Hard pass on adding to position.`}>
        <span className="chip" style={signalTone(CHASE_COLORS.highIntoEarnings)}>
          ⛔ high + earnings
        </span>
      </Tooltip>
    );
  }
  if (sig.chase === 'near_high') {
    return (
      <Tooltip text={`Within ${(config.chaseProximity * 100).toFixed(0)}% of its 6-month local high — avoid chasing at a peak. Wait for a meaningful pullback.`}>
        <span className="chip" style={signalTone(CHASE_COLORS.nearHigh)}>
          ⚠ near high
        </span>
      </Tooltip>
    );
  }
  const tier = config.drawdownTiers.find(t => t.label === sig.drawdownState);
  const color = tier?.color ?? '#C2392B';
  const tipText = tier
    ? `Down ${Math.abs(tier.threshold * 100).toFixed(0)}%+ from its 6-month local high — at the "${tier.label}" dip tier. Expand the card to check all 5 eligibility gates.`
    : 'At a drawdown tier.';
  return (
    <Tooltip text={tipText}>
      <span className="chip" style={signalTone(color)}>
        ↘ {sig.drawdownState}
      </span>
    </Tooltip>
  );
}

// ── Signal legend ─────────────────────────────────────────────────────────────

function SignalLegend({ config }: { config: SignalConfig }) {
  const sortedTiers = [...config.drawdownTiers].sort((a, b) => b.threshold - a.threshold);
  return (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
      <span style={{ fontSize: '12px', color: 'var(--text-dim)', flexShrink: 0 }}>Legend</span>
      <Tooltip text={`Within ${(config.chaseProximity * 100).toFixed(0)}% of the 6-month local high — price is at a peak, don't add to position.`}>
        <span className="chip" style={signalTone(CHASE_COLORS.nearHigh)}>⚠ near high</span>
      </Tooltip>
      <Tooltip text={`Near high AND earnings within ${config.earningsWindowDays} days — two compounding risks. Hard pass.`}>
        <span className="chip" style={signalTone(CHASE_COLORS.highIntoEarnings)}>⛔ high + earnings</span>
      </Tooltip>
      {sortedTiers.map(tier => (
        <Tooltip key={tier.label} text={`Down ${Math.abs(tier.threshold * 100).toFixed(0)}%+ from local high — "${tier.label}" tier. Expand any card to check 5-gate dip-buy eligibility.`}>
          <span className="chip" style={signalTone(tier.color)}>
            ↘ {tier.label} · down {Math.abs(tier.threshold * 100).toFixed(0)}%+
          </span>
        </Tooltip>
      ))}
    </div>
  );
}

function cardAccent(sig: PositionSignal, config: SignalConfig): string {
  if (sig.chase === 'high_into_earnings') return CHASE_COLORS.highIntoEarnings;
  if (sig.chase === 'near_high') return CHASE_COLORS.nearHigh;
  const tier = config.drawdownTiers.find(t => t.label === sig.drawdownState);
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
    ? Math.min(...config.drawdownTiers.map(t => t.threshold))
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
              <span title="Basis may be a parabolic spike — signals discounted" style={{ marginLeft: '5px', fontSize: '12px', color: 'var(--warn)' }}>⚡</span>
            )}
            {sig.referenceQuality !== 'full' && (
              <span title={sig.referenceQuality === 'fallback' ? 'Using 52-week high as fallback' : 'Limited price history'} style={{ marginLeft: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>
                {sig.referenceQuality === 'fallback' ? '~' : '!'}
              </span>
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
                <span style={{ borderBottom: '1px dotted var(--text-dim)', cursor: 'help' }}>Local high ⓘ</span>
              </Tooltip>
              <span style={{ margin: '0 4px' }}>→</span>
              <span>Current</span>
            </div>
            <div style={{ fontSize: '14px', color: 'var(--text-bright)' }}>
              ${sig.referenceHigh.toFixed(2)}
              <span style={{ color: 'var(--text-dim)', margin: '0 5px' }}>→</span>
              ${sig.currentPrice.toFixed(2)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>Drawdown</div>
            <div style={{ fontSize: '14px', color: signalTone(accent).color, fontWeight: 600 }}>
              {(sig.drawdown * 100).toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Earnings inline */}
        {sig.daysToEarnings !== null && sig.daysToEarnings <= config.earningsWindowDays && (
          <div style={{ marginTop: '7px', fontSize: '12px', color: CHASE_COLORS.highIntoEarnings, fontWeight: 600 }}>
            earnings in {sig.daysToEarnings}d ({sig.earningsDate})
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
        Dip-buy eligibility
      </button>

      {/* Expanded gates */}
      {expanded && (
        <div style={{ padding: '10px 12px 12px', borderTop: '1px solid var(--border-faint)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <Gate ok={sig.drawdown <= deepestThreshold} label={`Down ${Math.abs(deepestThreshold * 100).toFixed(0)}% or more from local high`} />
          <Gate
            ok={buckets[ticker] === 'dip-buy'}
            label="Decision is Dip-buy"
            action={
              <select value={buckets[ticker] ?? ''} onChange={e => onSetBucket(ticker, (e.target.value as HoldingBucket) || null)} style={selectStyle}>
                {BUCKET_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            }
          />
          <Gate ok={sig.cashFlowEligible} label="Cash-flow eligible asset" />
          <Gate
            ok={thesisOk}
            label="Thesis intact"
            action={
              <button onClick={() => onSetThesis(ticker, !thesisOk)} aria-pressed={thesisOk} aria-label={`Thesis intact for ${ticker}`} className="icon-btn" style={{ minHeight: '24px', color: thesisOk ? 'var(--gain)' : 'var(--loss)' }}>
                {thesisOk ? '✓' : '✗'}
              </button>
            }
          />
          <Gate ok={!sig.referenceInflated} label="Basis not inflated" />

          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Asset type</span>
            <select value={pos.assetType} onChange={e => onSetAssetType(ticker, e.target.value as AssetType)} style={selectStyle}>
              {ELIGIBLE_ASSET_TYPES.map(t => <option key={t} value={t}>{ASSET_TYPE_LABELS[t]}</option>)}
            </select>
          </div>

          {sig.earningsDate && (
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '3px' }}>
              Next earnings: <span style={{ }}>{sig.earningsDate}</span>
              {sig.daysToEarnings !== null && ` (${sig.daysToEarnings}d)`}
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

  const silentCount = investable.filter(p => {
    const sig = signals[p.ticker.toUpperCase()];
    return sig && sig.chase === 'ok' && sig.drawdownState === 'normal';
  }).length;

  const hasSignals = Object.keys(signals).length > 0;

  return (
    <Section
      id="signals"
      meta="how far each holding is below its recent high"
      actions={
        <button onClick={onRefresh} disabled={loading} className="btn btn-sm">
          <Icon name="refresh" size={14} style={{ animation: loading ? 'spin 1s linear infinite' : undefined }} />
          {loading ? 'Loading…' : 'Refresh signals'}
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
            Retry
          </button>
        </div>
      )}

      {!hasSignals && !loading && (
        <div style={{ padding: '16px 20px 28px', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
          Price history loads when you open this tab. Use Refresh signals to reload.
        </div>
      )}

      {hasSignals && activeRows.length === 0 && (
        <div style={{ padding: '16px 20px 28px', textAlign: 'center' }}>
          <div style={{ fontSize: '14px', color: 'var(--gain)', fontWeight: 500 }}>No signals — execute the plan.</div>
          {silentCount > 0 && (
            <div style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--text-dim)' }}>
              All {silentCount} positions are quiet.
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
              {silentCount} position{silentCount !== 1 ? 's' : ''} not shown — no signals
            </p>
          )}
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--border-faint)', padding: '8px 20px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={() => setShowConfig(v => !v)}
          aria-expanded={showConfig}
          className="btn btn-sm"
        >
          {showConfig ? 'Hide settings' : 'Signal settings'}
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
