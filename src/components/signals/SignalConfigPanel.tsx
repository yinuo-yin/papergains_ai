import { useState } from 'react';
import type { SignalConfig, DrawdownTier } from '../../types';
import { Tooltip } from '../ui/Tooltip';
import { t } from '../../i18n';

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
      <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
        {label}
        {hint && <Tooltip text={hint}><span style={{ marginLeft: '4px', padding: '0 6px', cursor: 'help', opacity: 0.5 }}>ⓘ</span></Tooltip>}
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
        className="field" style={{ width: '110px', minHeight: '36px', padding: '4px 8px' }}
      />
    </label>
  );
}

export function SignalConfigPanel({ config, onUpdate }: Props) {
  const [draft, setDraft] = useState<SignalConfig>(config);

  function save() { onUpdate(draft); }

  function updateTier(idx: number, patch: Partial<DrawdownTier>) {
    const tiers = draft.drawdownTiers.map((tier, i) => i === idx ? { ...tier, ...patch } : tier);
    setDraft({ ...draft, drawdownTiers: tiers });
  }

  function addTier() {
    const deepest = Math.min(...draft.drawdownTiers.map(tier => tier.threshold), -0.30);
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
        <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '10px' }}>
          {t().signalConfig.tiers}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {draft.drawdownTiers.map((tier, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <input
                value={tier.label}
                onChange={e => updateTier(i, { label: e.target.value })}
                placeholder={t().signalConfig.label}
                className="field" style={{ width: '124px', minHeight: '36px', padding: '4px 8px' }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>
                {t().signalConfig.threshold}
                <input
                  type="number"
                  value={+(tier.threshold * 100).toFixed(1)}
                  step="1"
                  max="-1"
                  onChange={e => { const v = parseFloat(e.target.value); if (!isNaN(v)) updateTier(i, { threshold: v / 100 }); }}
                  className="field" style={{ width: '80px', minHeight: '36px', padding: '4px 8px' }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>
                {t().signalConfig.color}
                <input
                  type="color"
                  value={tier.color}
                  onChange={e => updateTier(i, { color: e.target.value })}
                  style={{ width: '28px', height: '24px', border: '1px solid var(--border)', borderRadius: '3px', cursor: 'pointer', padding: '1px' }}
                />
              </label>
              <button
                onClick={() => removeTier(i)}
                className="icon-btn"
                aria-label={t().signalConfig.removeTier(tier.label)}
              >×</button>
            </div>
          ))}
          <button
            onClick={addTier}
            className="btn btn-sm"
            style={{ alignSelf: 'flex-start', marginTop: '4px' }}
          >
            {t().signalConfig.addTier}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '10px' }}>
            {t().signalConfig.dontChase}
          </div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <NumField label={t().signalConfig.chaseProximity} value={draft.chaseProximity} pct step={0.5}
              onChange={v => setDraft({ ...draft, chaseProximity: v })}
              hint={t().signalConfig.chaseHint} />
            <NumField label={t().signalConfig.earningsWindow} value={draft.earningsWindowDays} step={1} min={1}
              onChange={v => setDraft({ ...draft, earningsWindowDays: Math.round(v) })}
              hint={t().signalConfig.earningsWindowHint} />
          </div>
        </div>

        <div>
          <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '10px' }}>
            {t().signalConfig.referenceHigh}
          </div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <NumField label={t().signalConfig.lookback} value={draft.refLookbackDays} step={1} min={20}
              onChange={v => setDraft({ ...draft, refLookbackDays: Math.round(v) })}
              hint={t().signalConfig.lookbackHint} />
            <NumField label={t().signalConfig.exclude} value={draft.refExcludeRecentDays} step={1} min={0}
              onChange={v => setDraft({ ...draft, refExcludeRecentDays: Math.round(v) })}
              hint={t().signalConfig.excludeHint} />
            <NumField label={t().signalConfig.spikeMult} value={draft.spikeGuardMult} step={0.05} min={1}
              onChange={v => setDraft({ ...draft, spikeGuardMult: v })}
              hint={t().signalConfig.spikeMultHint} />
            <NumField label={t().signalConfig.spikeSma} value={draft.spikeGuardSmaDays} step={1} min={10}
              onChange={v => setDraft({ ...draft, spikeGuardSmaDays: Math.round(v) })}
              hint={t().signalConfig.spikeSmaHint} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={save}
          className="btn btn-primary"
        >
          {t().signalConfig.apply}
        </button>
        <button
          onClick={() => setDraft(config)}
          className="btn btn-sm"
        >
          {t().signalConfig.reset}
        </button>
      </div>
    </div>
  );
}
