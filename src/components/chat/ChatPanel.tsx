import { useEffect, useRef, useState } from 'react';
import { useVaultController } from '../../vault/VaultContext';
import type { Buddy } from '../../hooks/useBuddy';
import { BuddyPanel, type ContextInput } from './BuddyPanel';
import { Icon } from '../ui/Icon';
import { PanelTabs } from '../layout/PanelTabs';
import { OwnAiPrompt, type OwnAiPromptProps } from './OwnAiPrompt';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { t } from '../../i18n';

interface Props extends OwnAiPromptProps {
  buddy: Buddy;
  /** Beside the page when true, a full-screen sheet when false. */
  wide: boolean;
  opener: HTMLElement;
  onClose: () => void;
  /** Set where the decision board shares this panel. */
  onShowBoard?: () => void;
  /** What the buddy's summary needs beyond the prompt for your own AI. */
  market: Pick<ContextInput, 'holdings' | 'quotes' | 'watchData' | 'ranges'>;
  onTry: (ticker: string) => void;
}

type View = 'buddy' | 'own';
const VIEWS: View[] = ['buddy', 'own'];

export function ChatPanel({ buddy, wide, opener, onClose, onShowBoard, market, onTry, ...portfolio }: Props) {
  const { chatSession } = useVaultController();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useVisualViewport(panel);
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
    return () => {
      // Opened from the board's own tab, which was replaced meanwhile: go to the tab that took its place.
      (opener.isConnected ? opener : document.querySelector<HTMLElement>('[data-panel-tab]'))?.focus();
    };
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
      className={wide ? 'buddy-panel card side-panel' : 'buddy-panel buddy-sheet'}
      role={wide ? undefined : 'dialog'}
      aria-modal={wide ? undefined : true}
      aria-label={t().buddy.panel}
      // The sheet sits under the app's pop-ups (zIndex 100+) so they open above it.
      style={wide ? undefined : { position: 'fixed', inset: 0, zIndex: 90, display: 'flex', flexDirection: 'column', background: 'var(--bg-subtle)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '12px' }}>
        {wide && onShowBoard
          ? <PanelTabs active="buddy" onSelect={onShowBoard} />
          : <h2 style={{ flex: 1, margin: '0 0 0 4px', fontSize: '16px', fontWeight: 700 }}>{t().buddy.title}</h2>}
        <button ref={closeButton} onClick={onClose} aria-label={t().buddy.closeChat} className="icon-btn" style={{ minWidth: '36px', minHeight: '36px' }}><Icon name="close" /></button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 16px 10px', borderBottom: '1px solid var(--border)' }}>
        <div role="tablist" aria-label={t().buddy.chatMode} style={{ display: 'flex', flex: 1, gap: '16px' }}>
          {VIEWS.map(id => (
            <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}
              style={{ minHeight: '32px', padding: 0, border: 'none', borderBottom: `2px solid ${view === id ? 'var(--accent)' : 'transparent'}`, background: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: view === id ? 'var(--text-bright)' : 'var(--text-dim)' }}>
              {id === 'buddy' ? t().buddy.chat : t().buddy.ownAi}
            </button>
          ))}
        </div>
        {view === 'buddy' && <button onClick={buddy.newChat} className="btn btn-sm">{t().buddy.newChat}</button>}
      </div>
      {view === 'own'
        ? <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 16px 16px' }}><OwnAiPrompt {...portfolio} /></div>
        // Keyed so that Forget shows the notice again in an open panel.
        : <BuddyPanel key={chatSession} input={{ snapshot, profile, accounts, watchItems, buckets, earnings, ...market }} buddy={buddy} onEditProfile={portfolio.onEditProfile} onTry={onTry} />}
    </aside>
  );
}
