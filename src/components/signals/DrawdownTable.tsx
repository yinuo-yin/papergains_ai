import { useState } from 'react';
import { CHASE_COLORS } from '../../types';
import type { Position, PositionSignal, SignalConfig, HoldingBucket, AssetType } from '../../types';
import { ASSET_TYPE_LABELS } from './assetTypeLabels';

interface Props {
  positions: Position[];
  signals: Record<string, PositionSignal>;
  config: SignalConfig;
  thesis: Record<string, boolean>;
  buckets: Record<string, HoldingBucket>;
  onSetThesis: (ticker: string, value: boolean) => void;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onSetAssetType: (ticker: string, type: AssetType) => void;
}

const LOCAL_HIGH_TOOLTIP =
  'Local high: max split-adjusted close over the past 6 months (126 trading days), ' +
  'excluding the last 3 days so a fresh spike can\'t become its own baseline. ' +
  'Spike-protected: if this high was >40% above its 50-day average at the time, signals are discounted. ' +
  'Not the 52-week high.';

function fmtPct(n: number, sign = true): string {
  return (sign && n >= 0 ? '+' : '') + (n * 100).toFixed(1) + '%';
}

const ELIGIBLE_ASSET_TYPES: AssetType[] = ['stock', 'etf', 'etf_broad', 'commodity', 'crypto', 'thematic_basket'];
const BUCKET_OPTIONS: { value: HoldingBucket | ''; label: string }[] = [
  { value: '',           label: '—' },
  { value: 'add',        label: 'Add' },
  { value: 'dip-buy',   label: 'Dip-Buy' },
  { value: 'hold',       label: 'Hold' },
  { value: 'exit-watch', label: 'Exit Watch' },
];

export function DrawdownTable({
  positions, signals, config, thesis, buckets,
  onSetThesis, onSetBucket, onSetAssetType,
}: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const rows = positions
    .filter(p => p.assetType !== 'cash' && signals[p.ticker.toUpperCase()])
    .map(p => ({ pos: p, sig: signals[p.ticker.toUpperCase()] }))
    .sort((a, b) => a.sig.drawdown - b.sig.drawdown); // worst drawdown first

  if (rows.length === 0) return null;

  // Find the tier color for a drawdownState
  function tierColor(state: string): string {
    if (state === 'normal') return 'var(--text-dim)';
    const tier = config.drawdownTiers.find(t => t.label === state);
    return tier?.color ?? 'var(--text-dim)';
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
        <thead>
          <tr>
            <th style={TH_L}>Ticker</th>
            <th style={TH_R}>
              <span title={LOCAL_HIGH_TOOLTIP} style={{ cursor: 'help', borderBottom: '1px dotted var(--text-dim)' }}>
                Local high ⓘ
              </span>
            </th>
            <th style={TH_R}>Current</th>
            <th style={TH_R}>Drawdown</th>
            <th style={TH_R}>Proximity</th>
            <th style={TH_C}>Chase?</th>
            <th style={TH_C}>Thesis</th>
            <th style={TH_C}>Bucket</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ pos, sig }) => {
            const ticker  = pos.ticker.toUpperCase();
            const isOpen  = expanded === ticker;
            const color   = tierColor(sig.drawdownState);
            const thesisOk = thesis[ticker] ?? true;

            return [
              <tr
                key={ticker}
                onClick={() => setExpanded(isOpen ? null : ticker)}
                style={{
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border-faint)',
                  background: isOpen ? 'var(--bg-elevated)' : 'transparent',
                  transition: 'background 0.1s',
                }}
              >
                {/* Ticker */}
                <td style={TD_L}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: 'var(--text-bright)' }}>
                    {ticker}
                  </span>
                  {sig.referenceInflated && (
                    <span title="Basis may be a parabolic spike — signals discounted"
                      style={{ marginLeft: '4px', fontSize: '0.6rem', color: '#F59E0B' }}>⚡</span>
                  )}
                  {sig.referenceQuality === 'fallback' && (
                    <span title="Using 52-week high as fallback — lower confidence"
                      style={{ marginLeft: '4px', fontSize: '0.6rem', color: 'var(--text-dim)' }}>~</span>
                  )}
                  {sig.referenceQuality === 'limited' && (
                    <span title="Limited price history — signal indicative only"
                      style={{ marginLeft: '4px', fontSize: '0.6rem', color: 'var(--text-dim)' }}>!</span>
                  )}
                </td>

                {/* Local high */}
                <td style={{ ...TD_R, fontFamily: 'var(--font-mono)' }}>
                  ${sig.referenceHigh.toFixed(2)}
                </td>

                {/* Current price */}
                <td style={{ ...TD_R, fontFamily: 'var(--font-mono)' }}>
                  ${sig.currentPrice.toFixed(2)}
                </td>

                {/* Drawdown — colored by tier */}
                <td style={{ ...TD_R, fontFamily: 'var(--font-mono)', color, fontWeight: sig.drawdownState !== 'normal' ? 600 : 400 }}>
                  {fmtPct(sig.drawdown)}
                  {sig.drawdownState !== 'normal' && (
                    <span style={{ marginLeft: '4px', fontSize: '0.65rem', opacity: 0.8 }}>
                      {sig.drawdownState}
                    </span>
                  )}
                </td>

                {/* Proximity to high */}
                <td style={{ ...TD_R, fontFamily: 'var(--font-mono)', color: sig.chase === 'high_into_earnings' ? CHASE_COLORS.highIntoEarnings : sig.chase === 'near_high' ? CHASE_COLORS.nearHigh : 'var(--text-dim)', fontSize: '0.72rem' }}>
                  {fmtPct(sig.proximity, false)} from high
                </td>

                {/* Chase signal */}
                <td style={{ ...TD_C, fontSize: '0.68rem' }}>
                  {sig.chase === 'high_into_earnings' && (
                    <span style={{ color: CHASE_COLORS.highIntoEarnings }} title="At a high AND earnings coming — hard no">⛔ high+earn</span>
                  )}
                  {sig.chase === 'near_high' && (
                    <span style={{ color: CHASE_COLORS.nearHigh }} title="Near its high — don't chase">⚠ near high</span>
                  )}
                  {sig.chase === 'ok' && (
                    <span style={{ color: 'var(--text-dim)' }}>—</span>
                  )}
                </td>

                {/* Thesis toggle */}
                <td style={TD_C} onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => onSetThesis(ticker, !thesisOk)}
                    title={thesisOk ? 'Thesis intact — click to mark broken' : 'Thesis broken — click to restore'}
                    style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      fontSize: '0.72rem', padding: '1px 4px',
                      color: thesisOk ? 'var(--gain)' : 'var(--text-dim)',
                    }}
                  >
                    {thesisOk ? '✓' : '✗'}
                  </button>
                </td>

                {/* Bucket */}
                <td style={TD_C} onClick={e => e.stopPropagation()}>
                  <select
                    value={buckets[ticker] ?? ''}
                    onChange={e => onSetBucket(ticker, (e.target.value as HoldingBucket) || null)}
                    style={{
                      fontSize: '0.65rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                      borderRadius: '3px', padding: '1px 4px', color: 'var(--text-dim)', cursor: 'pointer',
                    }}
                  >
                    {BUCKET_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </td>
              </tr>,

              /* Expanded row */
              isOpen && (
                <tr key={`${ticker}-detail`} style={{ borderBottom: '1px solid var(--border-faint)', background: 'var(--bg-elevated)' }}>
                  <td colSpan={8} style={{ padding: '8px 16px 12px', fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                    <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                      {/* Dry-powder eligibility */}
                      <div>
                        <span style={{ fontWeight: 600, color: sig.eligibleForDryPowder ? 'var(--gain)' : 'var(--text-dim)' }}>
                          {sig.eligibleForDryPowder ? '✓ Dip-buy eligible' : '✗ Not dip-buy eligible'}
                        </span>
                        <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <GateRow ok={sig.drawdownState !== 'normal' && sig.drawdown <= Math.min(...config.drawdownTiers.map(t => t.threshold))} label={`Down ${Math.abs(Math.min(...config.drawdownTiers.map(t=>t.threshold))*100).toFixed(0)}% or more from local high`} />
                          <GateRow ok={buckets[ticker] === 'dip-buy'} label="Bucket = Dip-Buy" />
                          <GateRow ok={sig.cashFlowEligible} label="Cash-flow eligible asset" />
                          <GateRow ok={thesisOk} label="Thesis intact" />
                          <GateRow ok={!sig.referenceInflated} label="Reference not inflated" />
                        </div>
                      </div>
                      {/* Asset type */}
                      <div>
                        <div style={{ marginBottom: '4px', fontWeight: 500, color: 'var(--text)' }}>Asset type</div>
                        <select
                          value={pos.assetType}
                          onChange={e => onSetAssetType(ticker, e.target.value as AssetType)}
                          style={{
                            fontSize: '0.7rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                            borderRadius: '4px', padding: '3px 6px', color: 'var(--text)', cursor: 'pointer',
                          }}
                        >
                          {ELIGIBLE_ASSET_TYPES.map(t => (
                            <option key={t} value={t}>{ASSET_TYPE_LABELS[t]}</option>
                          ))}
                        </select>
                        <div style={{ marginTop: '4px', fontSize: '0.65rem' }}>
                          {sig.cashFlowEligible
                            ? '✓ eligible for dip-buy signals'
                            : '✗ not eligible (down ≠ cheap for this type)'}
                        </div>
                      </div>
                      {/* Earnings */}
                      {sig.earningsDate && (
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--text)', marginBottom: '2px' }}>Next earnings</div>
                          <div style={{ fontFamily: 'var(--font-mono)' }}>
                            {sig.earningsDate}
                            {sig.daysToEarnings !== null && ` (${sig.daysToEarnings}d)`}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function GateRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
      <span style={{ color: ok ? 'var(--gain)' : 'var(--loss)', fontSize: '0.68rem' }}>{ok ? '✓' : '✗'}</span>
      <span style={{ color: ok ? 'var(--text)' : 'var(--text-dim)', fontSize: '0.68rem' }}>{label}</span>
    </div>
  );
}

// ── Table styles ──────────────────────────────────────────────────────────────

const TH_BASE: React.CSSProperties = {
  padding: '7px 10px', fontSize: '0.62rem', color: 'var(--text-dim)',
  letterSpacing: '0.07em', textTransform: 'uppercase',
  borderBottom: '1px solid var(--border)', fontWeight: 500,
};
const TH_L: React.CSSProperties = { ...TH_BASE, textAlign: 'left' };
const TH_R: React.CSSProperties = { ...TH_BASE, textAlign: 'right' };
const TH_C: React.CSSProperties = { ...TH_BASE, textAlign: 'center' };

const TD_BASE: React.CSSProperties = { padding: '8px 10px', color: 'var(--text)' };
const TD_L: React.CSSProperties = { ...TD_BASE, textAlign: 'left' };
const TD_R: React.CSSProperties = { ...TD_BASE, textAlign: 'right' };
const TD_C: React.CSSProperties = { ...TD_BASE, textAlign: 'center' };
