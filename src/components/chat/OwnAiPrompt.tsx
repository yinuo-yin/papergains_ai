import { useState } from 'react';
import type { PortfolioSnapshot, UserProfile, WatchItem, HoldingBucket, TickerEarnings } from '../../types';
import { buildPrompt } from '../../engine/prompt';
import { locale, t } from '../../i18n';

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

const INTENT_IDS = ['risks', 'add', 'checkup', 'selloff', 'watchadd', 'exit'] as const;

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
  const [selectedIntent, setSelectedIntent] = useState<typeof INTENT_IDS[number] | 'custom'>(INTENT_IDS[0]);
  const [customQuestion, setCustomQuestion] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeQuestion = selectedIntent === 'custom'
    ? customQuestion
    : t().ownAi.intents[selectedIntent].q;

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
          {t().ownAi.cashToInvest(Object.entries(dryPowder).map(([acct, amt]) => `${acct} $${amt.toLocaleString(locale())}`).join(' · '))}
        </div>
      )}

      {/* ── Intent selector ─────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0 16px', borderBottom: '1px solid var(--border-faint)' }}>
        <p style={SECTION_TITLE}>{t().ownAi.explore}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {([...INTENT_IDS, 'custom'] as const).map(id => {
            const on = selectedIntent === id;
            return (
              <button key={id} aria-pressed={on} onClick={() => setSelectedIntent(id)} className="btn btn-sm"
                style={{ borderRadius: '99px', fontWeight: on ? 600 : 500, ...(on && { borderColor: 'var(--accent)', background: 'var(--accent-dim)', color: 'var(--accent)' }) }}>
                {id === 'custom' ? t().ownAi.custom : t().ownAi.intents[id].label}
              </button>
            );
          })}
        </div>
        {selectedIntent === 'custom' && (
          <textarea
            value={customQuestion}
            onChange={e => setCustomQuestion(e.target.value)}
            placeholder={t().ownAi.typeQuestion}
            rows={2}
            className="field" style={{ minHeight: '48px' }}
          />
        )}
      </section>

      {/* ── Profile: edited in the same window as the menu button ───── */}
      <section style={{ padding: '12px 0', borderBottom: '1px solid var(--border-faint)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <span style={{ ...SECTION_TITLE, margin: 0, display: 'block' }}>{t().nav.profile}</span>
          <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{t().ownAi.included}</span>
        </div>
        <button onClick={onEditProfile} className="btn btn-sm" style={{ flexShrink: 0 }}>{t().empty.editProfile}</button>
      </section>

      {/* ── Preview ─────────────────────────────────────────────────────── */}
      <section style={{ padding: '12px 0', borderBottom: '1px solid var(--border-faint)' }}>
        <button
          onClick={() => setShowPreview(v => !v)}
          className="link-btn"
          aria-expanded={showPreview}
        >
          {showPreview ? t().ownAi.hidePrompt : t().ownAi.showPrompt}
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
          {t().ownAi.warning}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleSend}
            disabled={!activeQuestion.trim()}
            className="btn btn-primary"
          >
            {copied ? t().ownAi.copied : t().ownAi.copy}
          </button>
        </div>
      </div>
    </div>
  );
}

