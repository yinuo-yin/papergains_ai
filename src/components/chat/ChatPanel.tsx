import { useEffect, useRef, useState } from 'react';
import { useVaultController } from '../../vault/VaultContext';
import type { Buddy } from '../../hooks/useBuddy';
import { BuddyPanel } from './BuddyPanel';
import { OwnAiPrompt, type OwnAiPromptProps } from './OwnAiPrompt';

interface Props extends OwnAiPromptProps {
  buddy: Buddy;
  /** Beside the page when true, a full-screen sheet when false. */
  wide: boolean;
  opener: HTMLElement;
  onClose: () => void;
}

const CLOSE_BTN: React.CSSProperties = { background: 'transparent', border: 'none', color: 'var(--text-bright)', cursor: 'pointer', padding: '4px 8px', lineHeight: 1, fontSize: '1.4rem', minWidth: '36px', minHeight: '36px' };
const NEW_CHAT_BTN: React.CSSProperties = { background: 'var(--bg-elevated)', border: '1px solid var(--accent)', borderRadius: '6px', color: 'var(--accent)', cursor: 'pointer', padding: '6px 12px', fontSize: '0.78rem', fontWeight: 500, minHeight: '36px' };

type View = 'buddy' | 'own';
const VIEWS: { id: View; label: string }[] = [{ id: 'buddy', label: 'Buddy' }, { id: 'own', label: 'Use your own AI' }];

export function ChatPanel({ buddy, wide, opener, onClose, ...portfolio }: Props) {
  const { chatSession } = useVaultController();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [openedWide] = useState(wide);
  const [view, setView] = useState<View>('buddy');
  const [viewOpener, setViewOpener] = useState(opener);

  // "Ask" on a holding passes a new opener: show the chat with the prefilled question.
  if (viewOpener !== opener) {
    setViewOpener(opener);
    setView('buddy');
  }

  useEffect(() => {
    const question = openedWide ? panel.current?.querySelector<HTMLElement>('[data-question]') : null;
    (question ?? closeButton.current)?.focus();
    return () => opener.focus();
  }, [openedWide, opener]);

  useEffect(() => {
    if (wide) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [wide]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && (!wide || panel.current?.contains(document.activeElement))) onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [wide, onClose]);

  const { snapshot, profile, accounts, watchItems, buckets, earnings = {} } = portfolio;

  return (
    <aside
      ref={panel}
      className="buddy-panel"
      role={wide ? undefined : 'dialog'}
      aria-modal={wide ? undefined : true}
      aria-label="Chat with the buddy"
      style={{
        display: 'flex', flexDirection: 'column', background: 'var(--bg-subtle)',
        // The sheet sits under the app's modals (zIndex 100+) so they open above it.
        ...(wide
          ? { position: 'sticky', top: 0, height: '100vh', width: '360px', flexShrink: 0, borderLeft: '1px solid var(--border)' }
          : { position: 'fixed', inset: 0, zIndex: 90 }),
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
        <h2 style={{ flex: 1, margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-bright)', letterSpacing: '-0.01em' }}>Investment buddy</h2>
        {view === 'buddy' && <button onClick={buddy.newChat} style={NEW_CHAT_BTN}>New chat</button>}
        <button ref={closeButton} onClick={onClose} aria-label="Close chat" style={CLOSE_BTN}>×</button>
      </div>
      <div role="tablist" aria-label="Chat mode" style={{ display: 'flex', gap: '4px', margin: '10px 16px 0', padding: '3px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: '8px' }}>
        {VIEWS.map(v => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}
            style={{ flex: 1, minHeight: '36px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: view === v.id ? 600 : 400, background: view === v.id ? 'var(--accent)' : 'transparent', color: view === v.id ? '#fff' : 'var(--text)' }}>
            {v.label}
          </button>
        ))}
      </div>
      {view === 'own'
        ? <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 16px 16px' }}><OwnAiPrompt {...portfolio} /></div>
        // Keyed so that Forget shows the notice again in an open panel.
        : <BuddyPanel key={chatSession} input={{ snapshot, profile, accounts, watchItems, buckets, earnings }} buddy={buddy} onEditProfile={portfolio.onEditProfile} />}
    </aside>
  );
}
