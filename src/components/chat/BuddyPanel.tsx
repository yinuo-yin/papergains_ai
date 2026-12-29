import { useEffect, useRef, useState } from 'react';
import { useVaultController } from '../../vault/VaultContext';
import { buildBuddyContext, buddyPreview, isProfileBlank, type BuddyContextInput } from '../../engine/buddyContext';
import { BUDDY_ACK_KEY, type AiChoice, ackValue, buddyAccess, isAcknowledged, splitTryLine } from '../../engine/buddyChat';
import type { Buddy } from '../../hooks/useBuddy';
import { BuddyAnswer } from './BuddyAnswer';
import { t } from '../../i18n';

const SMALL: React.CSSProperties = { fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.5, margin: 0 };
const SCROLL: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px' };
const PRE: React.CSSProperties = { width: '100%', minHeight: '180px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 10px', fontSize: '12.5px', fontFamily: 'var(--font-mono)', color: 'var(--text)', boxSizing: 'border-box' };

function Locked() {
  const vault = useVaultController();
  const access = buddyAccess(vault.phase.kind);
  const message = t().buddy.locked[access];
  return (
    <div style={{ padding: '14px', border: '1px dashed var(--border)', borderRadius: '8px' }}>
      <p style={{ ...SMALL, color: 'var(--text)', fontSize: '14px', marginBottom: access === 'sign-in' ? '10px' : 0 }}>{message}</p>
      {access === 'sign-in' && <button className="btn btn-primary" onClick={() => { void vault.signIn(); }}>{t().common.signIn}</button>}
    </div>
  );
}

function Notice({ onAccept }: { onAccept: () => void }) {
  const [ticked, setTicked] = useState(false);
  return (
    <div style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--bg-elevated)' }}>
      <p style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 600, color: 'var(--text-bright)' }}>{t().buddy.beforeChat}</p>
      <p style={{ ...SMALL, color: 'var(--text)', marginBottom: '10px' }}>
        {t().buddy.notice}
      </p>
      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px', marginBottom: '10px' }}>
        <input type="checkbox" checked={ticked} onChange={e => setTicked(e.target.checked)} /> {t().common.iUnderstand}
      </label>
      <button className="btn btn-primary" disabled={!ticked} onClick={onAccept}>{t().buddy.continue}</button>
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

export type ContextInput = Omit<BuddyContextInput, 'includeProfile' | 'shareAmounts'>;

function Answer({ content, onTry }: { content: string; onTry: (ticker: string) => void }) {
  const { text, tickers } = splitTryLine(content);
  return (
    <>
      <BuddyAnswer text={text} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {tickers.map(ticker => (
          <button key={ticker} className="btn btn-sm" style={{ marginTop: '8px' }} onClick={() => onTry(ticker)}>{t().buddy.tryPlayground(ticker)}</button>
        ))}
      </div>
    </>
  );
}

interface ChatProps {
  input: ContextInput;
  buddy: Buddy;
  onEditProfile: () => void;
  onTry: (ticker: string) => void;
}

function Chat({ input, buddy, onEditProfile, onTry }: ChatProps) {
  const [showSees, setShowSees] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const { turns, draft, includeProfile, ai, pending, error, failed } = buddy.chat;
  const owner = useIsOwner();
  const { shareAmounts } = buddy;
  const sharing = shareAmounts && ai !== 'gemini';
  const context = buildBuddyContext({ ...input, includeProfile, shareAmounts: sharing });
  const busy = pending !== null || buddy.cooling;
  const blank = isProfileBlank(input.profile, input.accounts);
  // While sharing, each account's text goes with its account, so the box is only about the shared text.
  const nothingToTick = isProfileBlank(input.profile, sharing ? [] : input.accounts);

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
          {t().buddy.questions.map(s => (
            <button key={s.label} disabled={busy} onClick={() => submit(s.q)} className="btn btn-sm" style={{ borderRadius: '99px', fontWeight: 500 }}>{s.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowWrap: 'anywhere' }}>
          {turns.map((turn, i) => (
            <div key={i} style={{ whiteSpace: turn.role === 'user' ? 'pre-wrap' : 'normal', fontSize: '14px', lineHeight: 1.5, padding: '10px 14px', borderRadius: '14px', alignSelf: turn.role === 'user' ? 'flex-end' : 'flex-start', background: turn.role === 'user' ? 'var(--text-bright)' : 'var(--bg-elevated)', color: turn.role === 'user' ? '#fff' : 'var(--text-bright)' }}>{turn.role === 'user' ? turn.content : <Answer content={turn.content} onTry={onTry} />}</div>
          ))}
          {pending !== null && (
            <>
              <div style={{ alignSelf: 'flex-end', fontSize: '14px', padding: '10px 14px', borderRadius: '14px', background: 'var(--text-bright)', color: '#fff' }}>{pending}</div>
              <p style={SMALL}>{t().buddy.thinking} <button className="link-btn" onClick={() => { keepFocus(); buddy.stop(); }}>{t().buddy.stop}</button></p>
            </>
          )}
          {error && (
            <p style={{ ...SMALL, color: 'var(--text)' }}>
              {error()} {failed && <button className="link-btn" onClick={() => submit(failed)}>{t().common.retry}</button>}
            </p>
          )}
        </div>
      </div>

      <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--border)' }}>
        <form onSubmit={e => { e.preventDefault(); submit(draft); }} style={{ display: 'flex', gap: '8px' }}>
          <input data-question aria-label={t().buddy.yourQuestion} value={draft} onChange={e => buddy.setDraft(e.target.value)} maxLength={1000} placeholder={t().buddy.askPlaceholder} className="field" style={{ flex: 1, minWidth: 0 }} />
          <button type="submit" disabled={busy || !draft.trim()} className="btn btn-primary">{t().buddy.send}</button>
        </form>
        {owner && (
          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px' }}>
            {t().buddy.ownerAi}
            <select className="field" value={ai} onChange={e => buddy.setAi(e.target.value as AiChoice)} style={{ width: 'auto' }}>
              <option value="claude">{t().buddy.claude}</option>
              <option value="gemini">{t().buddy.gemini}</option>
            </select>
          </label>
        )}
        <p style={{ ...SMALL, marginTop: '8px', ...(ai === 'gemini' && { color: 'var(--loss)' }) }}>{ai === 'gemini' ? t().buddy.geminiNote : shareAmounts ? t().buddy.noteAmounts : t().buddy.note}</p>
        <label style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px' }}>
          <input type="checkbox" checked={shareAmounts} onChange={e => buddy.setShareAmounts(e.target.checked)} />
          {t().buddy.shareAmounts}
          <span style={{ color: 'var(--text-dim)' }}>{t().buddy.shareAmountsNote}</span>
        </label>
        {!nothingToTick && (
          <label style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px' }}>
            <input type="checkbox" checked={includeProfile} onChange={e => buddy.setIncludeProfile(e.target.checked)} />
            {t().buddy.shareProfile}
            <span style={{ color: 'var(--text-dim)' }}>{t().common.sentAsWritten}</span>
          </label>
        )}
        <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
          <button className="link-btn" onClick={() => setShowSees(v => !v)} aria-expanded={showSees}>{showSees ? t().buddy.hideSees : t().buddy.sees}</button>
          <button className="link-btn" onClick={onEditProfile}>{blank ? t().buddy.addProfile : t().buddy.editProfile}</button>
        </div>
        {showSees && <textarea readOnly value={buddyPreview(context)} style={{ ...PRE, marginTop: '8px', minHeight: '140px' }} />}
      </div>
    </>
  );
}

/** The built-in buddy: locked for non-members, a one-time notice, then the chat. */
export function BuddyPanel(props: ChatProps) {
  const vault = useVaultController();
  const [acked, setAcked] = useState(() => isAcknowledged(localStorage.getItem(BUDDY_ACK_KEY)));
  const member = buddyAccess(vault.phase.kind) === 'member';

  if (member && acked) return <Chat {...props} />;
  return (
    <div style={SCROLL}>
      <div style={{ marginBottom: '14px' }}>
        {member ? <Notice onAccept={() => { localStorage.setItem(BUDDY_ACK_KEY, ackValue()); setAcked(true); }} /> : <Locked />}
      </div>
      <p style={SMALL}>{t().buddy.ownHint}</p>
    </div>
  );
}
