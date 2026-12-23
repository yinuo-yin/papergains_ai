import { useEffect, useRef, useState } from 'react';
import { useVaultController } from '../../vault/VaultContext';
import { buildBuddyContext, buddyPreview, isProfileBlank, type BuddyContextInput } from '../../engine/buddyContext';
import { BUDDY_ACK_KEY, BUDDY_NOTE, BUDDY_QUESTIONS, GEMINI_TEST_NOTE, type AiChoice, ackValue, buddyAccess, isAcknowledged } from '../../engine/buddyChat';
import type { Buddy } from '../../hooks/useBuddy';
import { BuddyAnswer } from './BuddyAnswer';

const SMALL: React.CSSProperties = { fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5, margin: 0 };
const SCROLL: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px' };
const PRE: React.CSSProperties = { width: '100%', minHeight: '180px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 10px', fontSize: '12.5px', fontFamily: 'var(--font-mono)', color: 'var(--text)', boxSizing: 'border-box' };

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
      <p style={{ ...SMALL, color: 'var(--text)', fontSize: '14px', marginBottom: access === 'sign-in' ? '10px' : 0 }}>{message}</p>
      {access === 'sign-in' && <button className="btn btn-primary" onClick={() => { void vault.signIn(); }}>Sign in</button>}
    </div>
  );
}

function Notice({ onAccept }: { onAccept: () => void }) {
  const [ticked, setTicked] = useState(false);
  return (
    <div style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--bg-elevated)' }}>
      <p style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 600, color: 'var(--text-bright)' }}>Before you chat</p>
      <p style={{ ...SMALL, color: 'var(--text)', marginBottom: '10px' }}>
        Chats go to Anthropic's Claude. Anthropic doesn't use them to train its models and keeps them only for a limited time.
        We send only percentages and tickers, never amounts or account details. Please don't type names, account numbers or dollar amounts in your questions.
      </p>
      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px', marginBottom: '10px' }}>
        <input type="checkbox" checked={ticked} onChange={e => setTicked(e.target.checked)} /> I understand
      </label>
      <button className="btn btn-primary" disabled={!ticked} onClick={onAccept}>Continue</button>
    </div>
  );
}

/** True for the site owner, who may test on the free Gemini tier. The server checks this again. */
function useIsOwner(): boolean {
  const vault = useVaultController();
  const uid = 'user' in vault.phase ? vault.phase.user?.uid : undefined;
  const [owner, setOwner] = useState<{ uid: string; owner: boolean } | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    void import('../../services/cloudVault').then(c => c.isOwner(uid)).then(o => { if (live) setOwner({ uid, owner: o }); }, () => {});
    return () => { live = false; };
  }, [uid]);
  return !!owner && owner.uid === uid && owner.owner;
}

type ContextInput = Omit<BuddyContextInput, 'includeProfile'>;

function Chat({ input, buddy, onEditProfile }: { input: ContextInput; buddy: Buddy; onEditProfile: () => void }) {
  const [showSees, setShowSees] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const { turns, draft, includeProfile, ai, pending, error, failed } = buddy.chat;
  const owner = useIsOwner();
  const context = buildBuddyContext({ ...input, includeProfile });
  const busy = pending !== null || buddy.cooling;
  const blank = isProfileBlank(input.profile, input.accounts);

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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {BUDDY_QUESTIONS.map(s => (
            <button key={s.label} disabled={busy} onClick={() => submit(s.q)} className="btn btn-sm" style={{ borderRadius: '99px', fontWeight: 500 }}>{s.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowWrap: 'anywhere' }}>
          {turns.map((t, i) => (
            <div key={i} style={{ whiteSpace: t.role === 'user' ? 'pre-wrap' : 'normal', fontSize: '14px', lineHeight: 1.5, padding: '10px 14px', borderRadius: '14px', alignSelf: t.role === 'user' ? 'flex-end' : 'flex-start', background: t.role === 'user' ? 'var(--text-bright)' : 'var(--bg-elevated)', color: t.role === 'user' ? '#fff' : 'var(--text-bright)' }}>{t.role === 'user' ? t.content : <BuddyAnswer text={t.content} />}</div>
          ))}
          {pending !== null && (
            <>
              <div style={{ alignSelf: 'flex-end', fontSize: '14px', padding: '10px 14px', borderRadius: '14px', background: 'var(--text-bright)', color: '#fff' }}>{pending}</div>
              <p style={SMALL}>The buddy is thinking… <button className="link-btn" onClick={() => { keepFocus(); buddy.stop(); }}>Stop</button></p>
            </>
          )}
          {error && (
            <p style={{ ...SMALL, color: 'var(--text)' }}>
              {error} {failed && <button className="link-btn" onClick={() => submit(failed)}>Retry</button>}
            </p>
          )}
        </div>
      </div>

      <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--border)' }}>
        <form onSubmit={e => { e.preventDefault(); submit(draft); }} style={{ display: 'flex', gap: '8px' }}>
          <input data-question aria-label="Your question" value={draft} onChange={e => buddy.setDraft(e.target.value)} maxLength={1000} placeholder="Ask about your portfolio…" className="field" style={{ flex: 1, minWidth: 0 }} />
          <button type="submit" disabled={busy || !draft.trim()} className="btn btn-primary">Send</button>
        </form>
        {owner && (
          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px' }}>
            AI (owner only):
            <select className="field" value={ai} onChange={e => buddy.setAi(e.target.value as AiChoice)} style={{ width: 'auto' }}>
              <option value="claude">Claude Haiku (members use this)</option>
              <option value="gemini">Free Gemini (for testing)</option>
            </select>
          </label>
        )}
        <p style={{ ...SMALL, marginTop: '8px', ...(ai === 'gemini' && { color: 'var(--loss)' }) }}>{ai === 'gemini' ? GEMINI_TEST_NOTE : BUDDY_NOTE}</p>
        {!blank && (
          <label style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px' }}>
            <input type="checkbox" checked={includeProfile} onChange={e => buddy.setIncludeProfile(e.target.checked)} />
            Also share my investment profile text
            <span style={{ color: 'var(--text-dim)' }}>Sent as you wrote it.</span>
          </label>
        )}
        <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
          <button className="link-btn" onClick={() => setShowSees(v => !v)} aria-expanded={showSees}>{showSees ? 'Hide what the buddy sees' : 'What the buddy sees'}</button>
          <button className="link-btn" onClick={onEditProfile}>{blank ? 'Add your investment profile' : 'Edit investment profile'}</button>
        </div>
        {showSees && <textarea readOnly value={buddyPreview(context)} style={{ ...PRE, marginTop: '8px', minHeight: '140px' }} />}
      </div>
    </>
  );
}

/** The built-in buddy: locked for non-members, a one-time notice, then the chat. */
export function BuddyPanel({ input, buddy, onEditProfile }: { input: ContextInput; buddy: Buddy; onEditProfile: () => void }) {
  const vault = useVaultController();
  const [acked, setAcked] = useState(() => isAcknowledged(localStorage.getItem(BUDDY_ACK_KEY)));
  const member = buddyAccess(vault.phase.kind) === 'member';

  if (member && acked) return <Chat input={input} buddy={buddy} onEditProfile={onEditProfile} />;
  return (
    <div style={SCROLL}>
      <div style={{ marginBottom: '14px' }}>
        {member ? <Notice onAccept={() => { localStorage.setItem(BUDDY_ACK_KEY, ackValue()); setAcked(true); }} /> : <Locked />}
      </div>
      <p style={SMALL}>You can also copy a prompt for an AI of your choice from the "Use your own AI" tab above.</p>
    </div>
  );
}
