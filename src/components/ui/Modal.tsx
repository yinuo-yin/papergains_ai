import { useEffect, useId, useRef, useState } from 'react';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { Icon } from './Icon';
import { isShown } from '../../utils/isShown';
import { t } from '../../i18n';

interface Props {
  title: string;
  maxWidth?: number;
  className?: string;
  onClose: () => void;
  /** Content that would be lost but was not typed in this window, such as a restored draft. */
  unsaved?: boolean;
  children: React.ReactNode;
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';

/** What had focus before each window opened. */
const openers = new WeakMap<Element, Element | null>();

/**
 * The one pop-up window: keeps Tab inside, closes with ×, Escape or a click outside, and gives
 * focus back. Once something is typed, a click outside no longer closes it.
 */
export function Modal({ title, maxWidth = 460, className = '', onClose, unsaved = false, children }: Props) {
  const card = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  useVisualViewport(overlay);

  const typed = useRef(false);

  // Read while rendering: an autofocused field takes focus before effects run.
  const [opener] = useState(() => document.activeElement);
  // When opened from a window that closes at the same time, focus goes back to what opened that one.
  const [fallback] = useState(() => {
    const from = document.activeElement?.closest('.modal-card');
    return from ? openers.get(from) : null;
  });

  useEffect(() => {
    if (!card.current?.contains(document.activeElement)) card.current?.focus();
    const back = opener?.closest('.modal-card') ? fallback : opener;
    openers.set(card.current!, back ?? null);
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      const target = opener?.isConnected ? opener : fallback;
      if (target instanceof HTMLElement) target.focus();
    };
  }, [opener, fallback]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        const items = [...card.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isShown);
        const at = items.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey ? at > 0 : at !== -1 && at < items.length - 1) return;
        e.preventDefault();
        items.at(e.shiftKey ? -1 : 0)?.focus();
        return;
      }
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // the buddy sheet behind stays open
      onClose();
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      ref={overlay}
      className="modal-overlay"
      style={{ position: 'fixed', inset: 0, background: 'rgba(20,24,26,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '16px' }}
      onClick={e => { if (e.target === e.currentTarget && !typed.current && !unsaved) onClose(); }}
    >
      <div ref={card} onInput={() => { typed.current = true; }} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`card modal-card ${className}`} style={{ width: '100%', maxWidth, maxHeight: '90vh', overflowY: 'auto', padding: '20px 24px 24px', boxShadow: 'var(--shadow)', outline: 'none' }}>
        <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
          <h2 id={titleId} style={{ flex: 1, margin: 0, fontSize: '18px', fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t().common.close} style={{ minWidth: '40px', minHeight: '40px', marginRight: '-10px' }}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
