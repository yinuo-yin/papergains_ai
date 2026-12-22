import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useVaultController } from '../../vault/VaultContext';
import { buildBuddyContext, buddyPreview, type BuddyContextInput } from '../../engine/buddyContext';
import { BUDDY_ACK_KEY, BUDDY_NOTE, BUDDY_QUESTIONS, ackValue, buddyAccess, isAcknowledged } from '../../engine/buddyChat';
import type { Buddy } from '../../hooks/useBuddy';
import { BuddyAnswer } from './BuddyAnswer';

const LINK_BTN: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', padding: 0, fontSize: '0.78rem', textDecoration: 'underline' };
const SMALL: React.CSSProperties = { fontSize: '0.72rem', color: 'var(--text-dim)', lineHeight: 1.5, margin: 0 };
const PRIMARY: React.CSSProperties = { background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '0.82rem', fontWeight: 500, cursor: 'pointer' };
const SCROLL: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px' };
const PRE: React.CSSProperties = { width: '100%', minHeight: '180px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 10px', fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--text)', boxSizing: 'border-box' };

function Locked() {
  const vault = useVaultController();
  const access = buddyAccess(vault.phase.kind);
  const message = {
    'sign-in': 'Sign in to chat with the buddy.',
    invite: 'The buddy is for invited members. Ask the owner for an invitation.',
    unlock: 'Finish unlocking your vault to chat with the buddy.',
    off: "The buddy isn't set up on this copy of the app (sign-in is not configured).",
    member: '',
  }[access];
  return (
    <div style={{ padding: '14px', border: '1px dashed var(--border)', borderRadius: '8px' }}>
      <p style={{ ...SMALL, color: 'var(--text)', fontSize: '0.82rem', marginBottom: access === 'sign-in' ? '10px' : 0 }}>{message}</p>
      {access === 'sign-in' && <button style={PRIMARY} onClick={() => { void vault.signIn(); }}>Sign in</button>}
    </div>
  );
}

function Notice({ onAccept }: { onAccept: () => void }) {
  const [ticked, setTicked] = useState(false);
  return (
    <div style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--bg-elevated)' }}>
      <p style={{ margin: '0 0 8px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-bright)' }}>Before you chat</p>
      <p style={{ ...SMALL, color: 'var(--text)', marginBottom: '10px' }}>
        Chats go to Google's free Gemini service. Google may keep them, use them to improve its products, and people may read them.
        We send only percentages and tickers, never amounts or account details. Please don't type names, account numbers or dollar amounts in your questions.
      </p>
      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.8rem', marginBottom: '10px' }}>
        <input type="checkbox" checked={ticked} onChange={e => setTicked(e.target.checked)} /> I understand
      </label>
      <button style={{ ...PRIMARY, opacity: ticked ? 1 : 0.45, cursor: ticked ? 'pointer' : 'not-allowed' }} disabled={!ticked} onClick={onAccept}>Continue</button>
    </div>
  );
}

/** The folded, secondary part of the panel. */
function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details style={{ marginBottom: '12px' }}>
      <summary style={{ ...SMALL, cursor: 'pointer' }}>{label}</summary>
      <div style={{ marginTop: '10px' }}>{children}</div>
    </details>
  );
}

type ContextInput = Omit<BuddyContextInput, 'includeProfile'>;

function Chat({ input, buddy, ownAi }: { input: ContextInput; buddy: Buddy; ownAi: ReactNode }) {
  const [showSees, setShowSees] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const { turns, draft, includeProfile, pending, error, failed } = buddy.chat;
  const context = buildBuddyContext({ ...input, includeProfile });
  const busy = pending !== null || buddy.cooling;

  useEffect(() => {
    if (log.current && (turns.length || pending !== null || error)) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pending, error]);

  // A clicked button that then disables or disappears would drop focus out of the panel.
  function keepFocus() {
    if (document.activeElement instanceof HTMLButtonElement) log.current?.focus();
  }

  function submit(question: string) {
    if (busy || !question.trim()) return;
    keepFocus();
    void buddy.ask(question, context);
  }

  return (
    <>
      <div ref={log} tabIndex={-1} style={{ ...SCROLL, outline: 'none' }}>
        <More label="What the buddy sees, or use your own AI">
          <button style={LINK_BTN} onClick={() => setShowSees(v => !v)}>{showSees ? 'Hide' : 'What the buddy sees'}</button>
          {showSees && <textarea readOnly value={buddyPreview(context)} style={{ ...PRE, marginTop: '8px' }} />}
          <div style={{ marginTop: '14px' }}>{ownAi}</div>
        </More>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {BUDDY_QUESTIONS.map(s => (
            <button key={s.label} disabled={busy} onClick={() => submit(s.q)} style={{ fontSize: '0.78rem', padding: '6px 14px', borderRadius: '20px', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', cursor: busy ? 'not-allowed' : 'pointer' }}>{s.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowWrap: 'anywhere' }}>
          {turns.map((t, i) => (
            <div key={i} style={{ whiteSpace: t.role === 'user' ? 'pre-wrap' : 'normal', fontSize: '0.82rem', lineHeight: 1.5, padding: '8px 12px', borderRadius: '8px', alignSelf: t.role === 'user' ? 'flex-end' : 'flex-start', background: t.role === 'user' ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: 'var(--text-bright)' }}>{t.role === 'user' ? t.content : <BuddyAnswer text={t.content} />}</div>
          ))}
          {pending !== null && (
            <>
              <div style={{ alignSelf: 'flex-end', fontSize: '0.82rem', padding: '8px 12px', borderRadius: '8px', background: 'var(--accent-dim)' }}>{pending}</div>
              <p style={SMALL}>The buddy is thinking… <button style={LINK_BTN} onClick={() => { keepFocus(); buddy.stop(); }}>Stop</button></p>
            </>
          )}
          {error && (
            <p style={{ ...SMALL, color: 'var(--text)' }}>
              {error} {failed && <button style={LINK_BTN} onClick={() => submit(failed)}>Retry</button>}
            </p>
          )}
        </div>
      </div>

      <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--border)' }}>
        <form onSubmit={e => { e.preventDefault(); submit(draft); }} style={{ display: 'flex', gap: '8px' }}>
          <input data-question value={draft} onChange={e => buddy.setDraft(e.target.value)} maxLength={1000} placeholder="Ask about your portfolio…" style={{ flex: 1, minWidth: 0, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 10px', fontSize: '0.82rem', color: 'var(--text-bright)' }} />
          <button type="submit" disabled={busy || !draft.trim()} style={{ ...PRIMARY, opacity: busy || !draft.trim() ? 0.45 : 1 }}>Send</button>
        </form>
        <p style={{ ...SMALL, marginTop: '8px' }}>{BUDDY_NOTE}</p>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.78rem', marginTop: '8px' }}>
          <input type="checkbox" checked={includeProfile} onChange={e => buddy.setIncludeProfile(e.target.checked)} />
          Also share my investment profile text (what I typed in the profile)
        </label>
      </div>
    </>
  );
}

/** The built-in buddy: locked for non-members, a one-time notice, then the chat. */
export function BuddyPanel({ input, buddy, ownAi }: { input: ContextInput; buddy: Buddy; ownAi: ReactNode }) {
  const vault = useVaultController();
  const [acked, setAcked] = useState(() => isAcknowledged(localStorage.getItem(BUDDY_ACK_KEY)));
  const member = buddyAccess(vault.phase.kind) === 'member';

  if (member && acked) return <Chat input={input} buddy={buddy} ownAi={ownAi} />;
  return (
    <div style={SCROLL}>
      <div style={{ marginBottom: '14px' }}>
        {member ? <Notice onAccept={() => { localStorage.setItem(BUDDY_ACK_KEY, ackValue()); setAcked(true); }} /> : <Locked />}
      </div>
      <More label="Or use your own AI (free)">{ownAi}</More>
    </div>
  );
}
