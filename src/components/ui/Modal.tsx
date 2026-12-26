import { useEffect, useId, useRef, useState } from 'react';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { Icon } from './Icon';
import { t } from '../../i18n';

interface Props {
  title: string;
  maxWidth?: number;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** The one pop-up window: closes with ×, Escape or a click outside, and gives focus back. */
export function Modal({ title, maxWidth = 460, className = '', onClose, children }: Props) {
  const card = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  useVisualViewport(overlay);

  // Read while rendering: an autofocused field takes focus before effects run.
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    if (!card.current?.contains(document.activeElement)) card.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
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
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div ref={card} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`card modal-card ${className}`} style={{ width: '100%', maxWidth, maxHeight: '90vh', overflowY: 'auto', padding: '20px 24px 24px', boxShadow: 'var(--shadow)', outline: 'none' }}>
        <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
          <h2 id={titleId} style={{ flex: 1, margin: 0, fontSize: '18px', fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t().common.close} style={{ minWidth: '40px', minHeight: '40px', marginRight: '-10px' }}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
