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

const HEADER_BTN: React.CSSProperties = { background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px 8px', lineHeight: 1 };

export function ChatPanel({ buddy, wide, opener, onClose, ...portfolio }: Props) {
  const { chatSession } = useVaultController();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [openedWide] = useState(wide);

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
        <h2 style={{ flex: 1, margin: 0, fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-bright)' }}>Chat with the buddy</h2>
        <button onClick={buddy.newChat} style={{ ...HEADER_BTN, fontSize: '0.78rem' }}>New chat</button>
        <button ref={closeButton} onClick={onClose} aria-label="Close chat" style={{ ...HEADER_BTN, fontSize: '1.2rem' }}>×</button>
      </div>
      {/* Keyed so that Forget shows the notice again in an open panel. */}
      <BuddyPanel
        key={chatSession}
        input={{ snapshot, profile, accounts, watchItems, buckets, earnings }}
        buddy={buddy}
        ownAi={<OwnAiPrompt {...portfolio} />}
      />
    </aside>
  );
}
