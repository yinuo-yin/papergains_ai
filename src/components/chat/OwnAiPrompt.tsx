import { useState } from 'react';
import type { PortfolioSnapshot, ProfileAnswers, UserProfile, WatchItem, HoldingBucket, TickerEarnings } from '../../types';
import { buildPrompt } from '../../engine/prompt';
import { ProfileSection } from '../profile/ProfileSection';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface OwnAiPromptProps {
  snapshot: PortfolioSnapshot;
  profile: UserProfile;
  accounts: string[];
  dryPowder: Record<string, number> | null;
  watchItems: WatchItem[];
  buckets: Record<string, HoldingBucket>;
  earnings?: Record<string, TickerEarnings>;
  onUpdateGlobal: (patch: Partial<ProfileAnswers>) => void;
  onUpdateAccount: (account: string, patch: Partial<ProfileAnswers>) => void;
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

const TEXTAREA: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '8px 10px',
  fontSize: '0.82rem',
  color: 'var(--text-bright)',
  fontFamily: 'var(--font-body)',
  lineHeight: 1.5,
  resize: 'vertical',
  outline: 'none',
  minHeight: '56px',
  boxSizing: 'border-box',
};

const SECTION_TITLE: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 600,
  color: 'var(--text-bright)',
  letterSpacing: '-0.01em',
  margin: '0 0 12px',
};

const BTN_PRIMARY: React.CSSProperties = {
  background: 'var(--accent)',
  color: '#fff',
  border: 'none',
  borderRadius: '8px',
  padding: '10px 20px',
  fontSize: '0.875rem',
  fontWeight: 500,
  cursor: 'pointer',
  letterSpacing: '-0.01em',
};

const EMPTY_PROFILE: ProfileAnswers = { goal: '', style: '', rules: '', other: '', updatedAt: 0 };

// ── Component ─────────────────────────────────────────────────────────────────

/** Copy a full prompt to paste into your own AI. */
export function OwnAiPrompt({ snapshot, profile, accounts, dryPowder, watchItems, buckets, earnings = {}, onUpdateGlobal, onUpdateAccount }: OwnAiPromptProps) {
  const [selectedIntent, setSelectedIntent] = useState<string>(INTENTS[0].id);
  const [customQuestion, setCustomQuestion] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [profileExpanded, setProfileExpanded] = useState(false);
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
        <div style={{ marginBottom: '4px', padding: '7px 12px', background: 'var(--accent-dim)', border: '1px solid rgba(13,128,104,0.2)', borderRadius: '6px', fontSize: '0.73rem', color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
          Dry powder: {Object.entries(dryPowder).map(([acct, amt]) => `${acct} $${amt.toLocaleString()}`).join(' · ')} — included in prompt
        </div>
      )}

      {/* ── Intent selector ─────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0 16px', borderBottom: '1px solid var(--border-faint)' }}>
        <p style={SECTION_TITLE}>What do you want to explore?</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {INTENTS.map(intent => (
            <button
              key={intent.id}
              onClick={() => setSelectedIntent(intent.id)}
              style={{
                fontSize: '0.78rem',
                padding: '6px 14px',
                borderRadius: '20px',
                border: `1px solid ${selectedIntent === intent.id ? 'var(--accent)' : 'var(--border)'}`,
                background: selectedIntent === intent.id ? 'var(--accent-dim)' : 'transparent',
                color: selectedIntent === intent.id ? 'var(--accent)' : 'var(--text)',
                cursor: 'pointer',
                transition: 'all 0.12s',
                fontWeight: selectedIntent === intent.id ? 500 : 400,
              }}
            >
              {intent.label}
            </button>
          ))}
          <button
            onClick={() => setSelectedIntent('custom')}
            style={{
              fontSize: '0.78rem',
              padding: '6px 14px',
              borderRadius: '20px',
              border: `1px solid ${selectedIntent === 'custom' ? 'var(--accent)' : 'var(--border)'}`,
              background: selectedIntent === 'custom' ? 'var(--accent-dim)' : 'transparent',
              color: selectedIntent === 'custom' ? 'var(--accent)' : 'var(--text)',
              cursor: 'pointer',
              transition: 'all 0.12s',
            }}
          >
            Custom…
          </button>
        </div>
        {selectedIntent === 'custom' && (
          <textarea
            value={customQuestion}
            onChange={e => setCustomQuestion(e.target.value)}
            placeholder="Type your question…"
            rows={2}
            style={{ ...TEXTAREA, minHeight: '48px' }}
          />
        )}
      </section>

      {/* ── Profile (collapsible) ────────────────────────────────────────── */}
      <section style={{ borderBottom: '1px solid var(--border-faint)' }}>
        <button
          onClick={() => setProfileExpanded(v => !v)}
          style={{ width: '100%', padding: '12px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
        >
          <div>
            <span style={{ ...SECTION_TITLE, margin: 0, display: 'block' }}>Investment profile</span>
            {!profileExpanded && (
              <span style={{ fontSize: '0.73rem', color: 'var(--text-dim)' }}>
                Included in every prompt · click to edit
              </span>
            )}
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', color: 'var(--text-dim)', flexShrink: 0, marginLeft: '12px' }}>
            {profileExpanded ? '▲' : '▼'}
          </span>
        </button>

        {profileExpanded && (
          <div style={{ paddingBottom: '12px' }}>
            <p style={{ margin: '0 0 16px', fontSize: '0.78rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
              Included verbatim in every prompt. Saved automatically.
            </p>
            <ProfileSection
              title="Global (cross-account)"
              answers={profile.global ?? EMPTY_PROFILE}
              showStyle
              onChange={onUpdateGlobal}
              onBlur={onUpdateGlobal}
            />
            {accounts.map(acct => (
              <ProfileSection
                key={acct}
                title={acct}
                answers={profile.accounts[acct] ?? EMPTY_PROFILE}
                onChange={patch => onUpdateAccount(acct, patch)}
                onBlur={patch => onUpdateAccount(acct, patch)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Preview ─────────────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0', borderBottom: '1px solid var(--border-faint)' }}>
        <button
          onClick={() => setShowPreview(v => !v)}
          style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '0.78rem', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem' }}>{showPreview ? '▼' : '▶'}</span>
          {showPreview ? 'Hide full prompt' : 'Preview full prompt'}
        </button>
        {showPreview && (
          <textarea
            readOnly
            value={prompt}
            style={{ ...TEXTAREA, marginTop: '12px', minHeight: '200px', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text)', background: 'var(--bg)', cursor: 'text' }}
          />
        )}
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div style={{ paddingTop: '12px' }}>
        <p style={{ margin: '0 0 16px', fontSize: '0.72rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
          ⚠ The copied prompt includes your full holdings and profile. Paste it only into an AI you trust.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleSend}
            disabled={!activeQuestion.trim()}
            style={{ ...BTN_PRIMARY, opacity: activeQuestion.trim() ? 1 : 0.45, cursor: activeQuestion.trim() ? 'pointer' : 'not-allowed', minWidth: '180px' }}
          >
            {copied ? '✓ Copied! Paste in your AI' : 'Copy prompt for your own AI →'}
          </button>
        </div>
      </div>
    </div>
  );
}

