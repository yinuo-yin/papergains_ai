import { useState } from 'react';
import type { PortfolioSnapshot, UserProfile, WatchItem, HoldingBucket, TickerEarnings } from '../../types';
import { buildPrompt } from '../../engine/prompt';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface OwnAiPromptProps {
  snapshot: PortfolioSnapshot;
  profile: UserProfile;
  accounts: string[];
  dryPowder: Record<string, number> | null;
  watchItems: WatchItem[];
  buckets: Record<string, HoldingBucket>;
  earnings?: Record<string, TickerEarnings>;
  onEditProfile: () => void;
}

const INTENTS = [
  { id: 'risks',    label: 'Concentration risks',   q: 'Identify my top concentration risks and suggest one concrete rebalancing action.' },
  { id: 'add',      label: 'What should I add?',    q: 'Given my current holdings and profile, what type of position would best diversify my portfolio?' },
  { id: 'checkup',  label: 'Full checkup',          q: 'Give me a full portfolio checkup: concentration, gaps, anything that stands out relative to my stated goals and risk tolerance.' },
  { id: 'selloff',  label: 'Tech selloff impact',   q: 'If tech/semiconductors sell off 20% broadly, what is my approximate dollar and percentage drawdown? Which positions are most exposed?' },
  { id: 'watchadd', label: 'What to add/buy?',      q: 'Based on my decision board (Add Watch, Add, Dip-Buy lists), which looks most worth acting on given my current portfolio and profile? Be specific.' },
  { id: 'exit',     label: 'What to exit?',         q: 'Based on my Exit Watch list, which position(s) make most sense to sell given my current concentration, gains/losses, and profile? Give a concrete recommendation.' },
];

// ── Styles ────────────────────────────────────────────────────────────────────

const SECTION_TITLE: React.CSSProperties = {
  fontSize: '14px',
  fontWeight: 700,
  color: 'var(--text-bright)',
  margin: '0 0 12px',
};

// ── Component ─────────────────────────────────────────────────────────────────

/** Copy a full prompt to paste into your own AI. */
export function OwnAiPrompt({ snapshot, profile, accounts, dryPowder, watchItems, buckets, earnings = {}, onEditProfile }: OwnAiPromptProps) {
  const [selectedIntent, setSelectedIntent] = useState<string>(INTENTS[0].id);
  const [customQuestion, setCustomQuestion] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeQuestion = selectedIntent === 'custom'
    ? customQuestion
    : (INTENTS.find(i => i.id === selectedIntent)?.q ?? '');

  const prompt = buildPrompt(snapshot, profile, activeQuestion, accounts, dryPowder, watchItems, buckets, earnings);

  function handleSend() {
    navigator.clipboard.writeText(prompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  }

  return (
    <div>
      {dryPowder !== null && Object.keys(dryPowder).length > 0 && (
        <div style={{ marginBottom: '4px', padding: '7px 12px', background: 'var(--accent-dim)', border: '1px solid var(--accent-dim)', borderRadius: '6px', fontSize: '13px', color: 'var(--accent)' }}>
          Cash to invest: {Object.entries(dryPowder).map(([acct, amt]) => `${acct} $${amt.toLocaleString()}`).join(' · ')} — included in prompt
        </div>
      )}

      {/* ── Intent selector ─────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0 16px', borderBottom: '1px solid var(--border-faint)' }}>
        <p style={SECTION_TITLE}>What do you want to explore?</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {[...INTENTS, { id: 'custom', label: 'Custom…' }].map(({ id, label }) => {
            const on = selectedIntent === id;
            return (
              <button key={id} aria-pressed={on} onClick={() => setSelectedIntent(id)} className="btn btn-sm"
                style={{ borderRadius: '99px', fontWeight: on ? 600 : 500, ...(on && { borderColor: 'var(--accent)', background: 'var(--accent-dim)', color: 'var(--accent)' }) }}>
                {label}
              </button>
            );
          })}
        </div>
        {selectedIntent === 'custom' && (
          <textarea
            value={customQuestion}
            onChange={e => setCustomQuestion(e.target.value)}
            placeholder="Type your question…"
            rows={2}
            className="field" style={{ minHeight: '48px' }}
          />
        )}
      </section>

      {/* ── Profile: edited in the same window as the menu button ───── */}
      <section style={{ padding: '12px 0', borderBottom: '1px solid var(--border-faint)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <span style={{ ...SECTION_TITLE, margin: 0, display: 'block' }}>Investment profile</span>
          <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Included in every copied prompt</span>
        </div>
        <button onClick={onEditProfile} className="btn btn-sm" style={{ flexShrink: 0 }}>Edit profile</button>
      </section>

      {/* ── Preview ─────────────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0', borderBottom: '1px solid var(--border-faint)' }}>
        <button
          onClick={() => setShowPreview(v => !v)}
          className="link-btn"
          aria-expanded={showPreview}
        >
          {showPreview ? 'Hide full prompt' : 'Preview full prompt'}
        </button>
        {showPreview && (
          <textarea
            readOnly
            value={prompt}
            className="field" style={{ marginTop: '12px', minHeight: '200px', fontFamily: 'var(--font-mono)', fontSize: '12.5px', color: 'var(--text)', background: 'var(--bg)', cursor: 'text' }}
          />
        )}
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div style={{ paddingTop: '12px' }}>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--text-dim)' }}>
          ⚠ The copied prompt includes your full holdings and profile. Paste it only into an AI you trust.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleSend}
            disabled={!activeQuestion.trim()}
            className="btn btn-primary"
          >
            {copied ? '✓ Copied! Paste in your AI' : 'Copy prompt for your own AI →'}
          </button>
        </div>
      </div>
    </div>
  );
}

