import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Position, PositionSignal, SignalConfig, HoldingBucket, AssetType } from '../../types';
import { CHASE_COLORS } from '../../types';
import { SignalConfigPanel } from './SignalConfigPanel';
import { ASSET_TYPE_LABELS } from './assetTypeLabels';

const ELIGIBLE_ASSET_TYPES: AssetType[] = ['stock', 'etf', 'etf_broad', 'commodity', 'crypto', 'thematic_basket'];

const BUCKET_OPTIONS: { value: HoldingBucket | ''; label: string }[] = [
  { value: '',           label: 'None' },
  { value: 'add',        label: 'Add' },
  { value: 'dip-buy',   label: 'Dip-Buy' },
  { value: 'hold',       label: 'Hold' },
  { value: 'exit-watch', label: 'Exit Watch' },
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
          background: '#1C3430',
          color: 'rgba(232,228,218,0.92)',
          border: '1px solid rgba(232,228,218,0.18)',
          borderRadius: '6px',
          padding: '8px 12px',
          fontSize: '0.72rem',
          lineHeight: 1.5,
          width: '280px',
          zIndex: 9999,
          pointerEvents: 'none',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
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
        <span style={{ fontSize: '0.65rem', background: `${CHASE_COLORS.highIntoEarnings}14`, color: CHASE_COLORS.highIntoEarnings, border: `1px solid ${CHASE_COLORS.highIntoEarnings}40`, borderRadius: '20px', padding: '2px 8px', whiteSpace: 'nowrap', cursor: 'default' }}>
          ⛔ high + earnings
        </span>
      </Tooltip>
    );
  }
  if (sig.chase === 'near_high') {
    return (
      <Tooltip text={`Within ${(config.chaseProximity * 100).toFixed(0)}% of its 6-month local high — avoid chasing at a peak. Wait for a meaningful pullback.`}>
        <span style={{ fontSize: '0.65rem', background: `${CHASE_COLORS.nearHigh}12`, color: CHASE_COLORS.nearHigh, border: `1px solid ${CHASE_COLORS.nearHigh}40`, borderRadius: '20px', padding: '2px 8px', whiteSpace: 'nowrap', cursor: 'default' }}>
          ⚠ near high
        </span>
      </Tooltip>
    );
  }
  const tier = config.drawdownTiers.find(t => t.label === sig.drawdownState);
  const color = tier?.color ?? '#B83225';
  const tipText = tier
    ? `Down ${Math.abs(tier.threshold * 100).toFixed(0)}%+ from its 6-month local high — at the "${tier.label}" dip tier. Expand the card to check all 5 eligibility gates.`
    : 'At a drawdown tier.';
  return (
    <Tooltip text={tipText}>
      <span style={{ fontSize: '0.65rem', background: `${color}18`, color, border: `1px solid ${color}40`, borderRadius: '20px', padding: '2px 8px', whiteSpace: 'nowrap', cursor: 'default' }}>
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
      <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.07em', flexShrink: 0 }}>Legend</span>
      <Tooltip text={`Within ${(config.chaseProximity * 100).toFixed(0)}% of the 6-month local high — price is at a peak, don't add to position.`}>
        <span style={{ fontSize: '0.62rem', background: `${CHASE_COLORS.nearHigh}12`, color: CHASE_COLORS.nearHigh, border: `1px solid ${CHASE_COLORS.nearHigh}40`, borderRadius: '20px', padding: '2px 8px', cursor: 'default' }}>⚠ near high</span>
      </Tooltip>
      <Tooltip text={`Near high AND earnings within ${config.earningsWindowDays} days — two compounding risks. Hard pass.`}>
        <span style={{ fontSize: '0.62rem', background: `${CHASE_COLORS.highIntoEarnings}14`, color: CHASE_COLORS.highIntoEarnings, border: `1px solid ${CHASE_COLORS.highIntoEarnings}40`, borderRadius: '20px', padding: '2px 8px', cursor: 'default' }}>⛔ high + earnings</span>
      </Tooltip>
      {sortedTiers.map(tier => (
        <Tooltip key={tier.label} text={`Down ${Math.abs(tier.threshold * 100).toFixed(0)}%+ from local high — "${tier.label}" tier. Expand any card to check 5-gate dip-buy eligibility.`}>
          <span style={{ fontSize: '0.62rem', background: `${tier.color}18`, color: tier.color, border: `1px solid ${tier.color}40`, borderRadius: '20px', padding: '2px 8px', cursor: 'default' }}>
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
  return tier?.color ?? '#B83225';
}

// ── Eligibility gate row ──────────────────────────────────────────────────────

function Gate({ ok, label, action }: { ok: boolean; label: string; action?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '24px' }}>
      <span style={{ fontSize: '0.72rem', color: ok ? 'var(--gain)' : 'var(--loss)', flexShrink: 0, width: '14px' }}>
        {ok ? '✓' : '✗'}
      </span>
      <span style={{ fontSize: '0.68rem', color: ok ? 'var(--text)' : 'var(--text-dim)', flex: 1 }}>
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
    fontSize: '0.68rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)',
    borderRadius: '3px', padding: '1px 4px', color: 'var(--text)', cursor: 'pointer',
  };

  return (
    <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderLeft: `3px solid ${accent}`, borderRadius: '6px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Card body */}
      <div style={{ padding: '10px 12px 10px' }}>
        {/* Header row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-bright)' }}>
            {ticker}
            {sig.referenceInflated && (
              <span title="Basis may be a parabolic spike — signals discounted" style={{ marginLeft: '5px', fontSize: '0.65rem', color: '#F59E0B' }}>⚡</span>
            )}
            {sig.referenceQuality !== 'full' && (
              <span title={sig.referenceQuality === 'fallback' ? 'Using 52-week high as fallback' : 'Limited price history'} style={{ marginLeft: '4px', fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                {sig.referenceQuality === 'fallback' ? '~' : '!'}
              </span>
            )}
          </span>
          <SignalBadge sig={sig} config={config} />
        </div>

        {/* Drawdown bar */}
        <div style={{ height: '4px', background: 'var(--border)', borderRadius: '2px', marginBottom: '10px' }}>
          <div style={{ width: `${fill * 100}%`, height: '100%', background: accent, borderRadius: '2px' }} />
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', letterSpacing: '0.05em', marginBottom: '3px' }}>
              <Tooltip text={localHighTooltip(config)}>
                <span style={{ borderBottom: '1px dotted var(--text-dim)', cursor: 'help' }}>Local high ⓘ</span>
              </Tooltip>
              <span style={{ margin: '0 4px' }}>→</span>
              <span>Current</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-bright)' }}>
              ${sig.referenceHigh.toFixed(2)}
              <span style={{ color: 'var(--text-dim)', margin: '0 5px' }}>→</span>
              ${sig.currentPrice.toFixed(2)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', letterSpacing: '0.05em', marginBottom: '3px' }}>Drawdown</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', color: accent, fontWeight: 600 }}>
              {(sig.drawdown * 100).toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Earnings inline */}
        {sig.daysToEarnings !== null && sig.daysToEarnings <= config.earningsWindowDays && (
          <div style={{ marginTop: '7px', fontSize: '0.65rem', color: CHASE_COLORS.highIntoEarnings }}>
            earnings in {sig.daysToEarnings}d ({sig.earningsDate})
          </div>
        )}
      </div>

      {/* Expand toggle */}
      <button
        onClick={() => setExpanded(v => !v)}
        style={{
          width: '100%', padding: '5px 12px', background: 'transparent', border: 'none',
          borderTop: '1px solid var(--border-faint)', fontSize: '0.65rem', color: 'var(--text-dim)',
          cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '5px',
        }}
      >
        <span style={{ fontSize: '0.5rem' }}>{expanded ? '▼' : '▶'}</span>
        Dip-buy eligibility
      </button>

      {/* Expanded gates */}
      {expanded && (
        <div style={{ padding: '10px 12px 12px', borderTop: '1px solid var(--border-faint)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <Gate ok={sig.drawdown <= deepestThreshold} label={`Down ${Math.abs(deepestThreshold * 100).toFixed(0)}% or more from local high`} />
          <Gate
            ok={buckets[ticker] === 'dip-buy'}
            label="Bucket = Dip-Buy"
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
              <button onClick={() => onSetThesis(ticker, !thesisOk)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '0.78rem', color: thesisOk ? 'var(--gain)' : 'var(--loss)', padding: '0 2px' }}>
                {thesisOk ? '✓' : '✗'}
              </button>
            }
          />
          <Gate ok={!sig.referenceInflated} label="Basis not inflated" />

          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-faint)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>Asset type</span>
            <select value={pos.assetType} onChange={e => onSetAssetType(ticker, e.target.value as AssetType)} style={selectStyle}>
              {ELIGIBLE_ASSET_TYPES.map(t => <option key={t} value={t}>{ASSET_TYPE_LABELS[t]}</option>)}
            </select>
          </div>

          {sig.earningsDate && (
            <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '3px' }}>
              Next earnings: <span style={{ fontFamily: 'var(--font-mono)' }}>{sig.earningsDate}</span>
              {sig.daysToEarnings !== null && ` (${sig.daysToEarnings}d)`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Status bar ────────────────────────────────────────────────────────────────

function StatusBar({ loading, onRefresh }: { loading: boolean; onRefresh: () => void }) {
  return (
    <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
      <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        Local High Signals
      </span>
      <button
        onClick={onRefresh}
        disabled={loading}
        style={{
          fontSize: '0.72rem', fontFamily: 'var(--font-mono)', padding: '4px 12px',
          borderRadius: '20px', border: '1px solid var(--border)',
          background: 'transparent', color: 'var(--text-dim)',
          cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.6 : 1,
          display: 'flex', alignItems: 'center', gap: '5px',
        }}
      >
        <span style={{ display: 'inline-block', animation: loading ? 'spin 1s linear infinite' : 'none' }}>↻</span>
        {loading ? 'Loading…' : 'Refresh Signals'}
      </button>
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
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>

      <StatusBar loading={loading} onRefresh={onRefresh} />

      {error && (
        <div style={{ padding: '10px 16px', fontSize: '0.72rem', color: 'var(--loss)', fontFamily: 'var(--font-mono)' }}>
          ⚠ {error}
          <button
            onClick={onRetry}
            style={{ marginLeft: '10px', fontSize: '0.7rem', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: '4px', cursor: 'pointer', padding: '1px 8px' }}
          >
            Retry
          </button>
        </div>
      )}

      {!hasSignals && !loading && (
        <div style={{ padding: '24px 16px', fontSize: '0.78rem', color: 'var(--text-dim)', textAlign: 'center' }}>
          Price history loads when you open this tab. Use Refresh Signals to reload.
        </div>
      )}

      {hasSignals && activeRows.length === 0 && (
        <div style={{ padding: '28px 16px', textAlign: 'center' }}>
          <div style={{ fontSize: '0.88rem', color: 'var(--gain)', fontWeight: 500 }}>No signals — execute the plan.</div>
          {silentCount > 0 && (
            <div style={{ marginTop: '6px', fontSize: '0.7rem', color: 'var(--text-dim)' }}>
              All {silentCount} positions are quiet.
            </div>
          )}
        </div>
      )}

      {hasSignals && activeRows.length > 0 && (
        <div style={{ padding: '16px' }}>
          <SignalLegend config={config} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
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
            <p style={{ marginTop: '12px', fontSize: '0.68rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
              {silentCount} position{silentCount !== 1 ? 's' : ''} not shown — no signals
            </p>
          )}
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--border-faint)', padding: '8px 16px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={() => setShowConfig(v => !v)}
          style={{ fontSize: '0.65rem', color: 'var(--text-dim)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px 6px' }}
        >
          {showConfig ? '▲ Hide settings' : '⚙ Signal settings'}
        </button>
      </div>

      {showConfig && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '16px' }}>
          <SignalConfigPanel config={config} onUpdate={onUpdateConfig} />
        </div>
      )}
    </div>
  );
}
