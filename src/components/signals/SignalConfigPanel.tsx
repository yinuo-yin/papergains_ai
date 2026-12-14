import { useState } from 'react';
import type { SignalConfig, DrawdownTier } from '../../types';

interface Props {
  config: SignalConfig;
  onUpdate: (cfg: SignalConfig) => void;
}

function NumField({
  label, value, onChange, step = 0.01, min, max, pct = false, hint,
}: {
  label: string; value: number; onChange: (v: number) => void;
  step?: number; min?: number; max?: number; pct?: boolean; hint?: string;
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
      <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.05em' }}>
        {label}
        {hint && <span title={hint} style={{ marginLeft: '4px', cursor: 'help', opacity: 0.5 }}>ⓘ</span>}
      </span>
      <input
        type="number"
        value={pct ? +(value * 100).toFixed(1) : value}
        step={pct ? step * 100 : step}
        min={min !== undefined ? (pct ? min * 100 : min) : undefined}
        max={max !== undefined ? (pct ? max * 100 : max) : undefined}
        onChange={e => {
          const raw = parseFloat(e.target.value);
          if (!isNaN(raw)) onChange(pct ? raw / 100 : raw);
        }}
        style={{
          width: '80px', padding: '4px 6px', fontSize: '0.72rem',
          fontFamily: 'var(--font-mono)', background: 'var(--bg-elevated)',
          border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text-bright)',
        }}
      />
    </label>
  );
}

export function SignalConfigPanel({ config, onUpdate }: Props) {
  const [draft, setDraft] = useState<SignalConfig>(config);

  function save() { onUpdate(draft); }

  function updateTier(idx: number, patch: Partial<DrawdownTier>) {
    const tiers = draft.drawdownTiers.map((t, i) => i === idx ? { ...t, ...patch } : t);
    setDraft({ ...draft, drawdownTiers: tiers });
  }

  function addTier() {
    const deepest = Math.min(...draft.drawdownTiers.map(t => t.threshold), -0.30);
    setDraft({
      ...draft,
      drawdownTiers: [...draft.drawdownTiers, { label: 'new', threshold: deepest - 0.05, color: '#94A3B8' }],
    });
  }

  function removeTier(idx: number) {
    setDraft({ ...draft, drawdownTiers: draft.drawdownTiers.filter((_, i) => i !== idx) });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '10px' }}>
          Drawdown tiers
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {draft.drawdownTiers.map((tier, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <input
                value={tier.label}
                onChange={e => updateTier(i, { label: e.target.value })}
                placeholder="label"
                style={{ width: '90px', padding: '4px 6px', fontSize: '0.72rem', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text-bright)', fontFamily: 'var(--font-mono)' }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                threshold %
                <input
                  type="number"
                  value={+(tier.threshold * 100).toFixed(1)}
                  step="1"
                  max="-1"
                  onChange={e => { const v = parseFloat(e.target.value); if (!isNaN(v)) updateTier(i, { threshold: v / 100 }); }}
                  style={{ width: '65px', padding: '4px 6px', fontSize: '0.72rem', fontFamily: 'var(--font-mono)', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text-bright)' }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                color
                <input
                  type="color"
                  value={tier.color}
                  onChange={e => updateTier(i, { color: e.target.value })}
                  style={{ width: '28px', height: '24px', border: '1px solid var(--border)', borderRadius: '3px', cursor: 'pointer', padding: '1px' }}
                />
              </label>
              <button
                onClick={() => removeTier(i)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: '0.8rem', lineHeight: 1 }}
              >×</button>
            </div>
          ))}
          <button
            onClick={addTier}
            style={{ alignSelf: 'flex-start', marginTop: '4px', fontSize: '0.68rem', color: 'var(--accent)', background: 'transparent', border: '1px dashed var(--accent)', borderRadius: '4px', padding: '3px 10px', cursor: 'pointer' }}
          >
            + Add tier
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '10px' }}>
            Don't-chase
          </div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <NumField label="Chase proximity %" value={draft.chaseProximity} pct step={0.5}
              onChange={v => setDraft({ ...draft, chaseProximity: v })}
              hint="Flag 'near high' if within this % of the local high. Default 5%." />
            <NumField label="Earnings window (days)" value={draft.earningsWindowDays} step={1} min={1}
              onChange={v => setDraft({ ...draft, earningsWindowDays: Math.round(v) })}
              hint="Flag 'high into earnings' if earnings are within this many days." />
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '10px' }}>
            Reference high
          </div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <NumField label="Lookback (days)" value={draft.refLookbackDays} step={1} min={20}
              onChange={v => setDraft({ ...draft, refLookbackDays: Math.round(v) })}
              hint="Rolling window for the local high. Default 126 ≈ 6 months." />
            <NumField label="Exclude recent (days)" value={draft.refExcludeRecentDays} step={1} min={0}
              onChange={v => setDraft({ ...draft, refExcludeRecentDays: Math.round(v) })}
              hint="Exclude the last N days so a fresh spike can't become its own baseline." />
            <NumField label="Spike guard mult" value={draft.spikeGuardMult} step={0.05} min={1}
              onChange={v => setDraft({ ...draft, spikeGuardMult: v })}
              hint="If the local high is more than this multiple above its 50-day SMA, it's flagged as inflated." />
            <NumField label="Spike guard SMA (days)" value={draft.spikeGuardSmaDays} step={1} min={10}
              onChange={v => setDraft({ ...draft, spikeGuardSmaDays: Math.round(v) })}
              hint="Number of days for the SMA used in the spike guard." />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={save}
          style={{ fontSize: '0.78rem', padding: '6px 16px', background: 'var(--accent)', border: 'none', borderRadius: '6px', color: '#fff', cursor: 'pointer', fontWeight: 500 }}
        >
          Apply
        </button>
        <button
          onClick={() => setDraft(config)}
          style={{ fontSize: '0.78rem', padding: '6px 16px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--text-dim)', cursor: 'pointer' }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}
