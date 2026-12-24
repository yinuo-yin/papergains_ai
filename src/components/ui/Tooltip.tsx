import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 280;

/** Explains on hover or tap. A portal, to escape cards that clip their content. */
export function Tooltip({ children, text, block }: { children: React.ReactNode; text: string; block?: boolean }) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  function show() {
    const r = ref.current!.getBoundingClientRect();
    const half = WIDTH / 2 + 8;
    setCoords({ top: r.top - 10, left: Math.min(Math.max(r.left + r.width / 2, half), window.innerWidth - half) });
  }

  useEffect(() => {
    if (!coords) return;
    const hide = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setCoords(null); };
    document.addEventListener('pointerdown', hide);
    document.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('scroll', hide, true);
    };
  }, [coords]);

  return (
    <span ref={ref} style={{ display: block ? 'block' : 'inline-block' }}
      onMouseEnter={show}
      onMouseLeave={() => setCoords(null)}
      // Keeps a tap from also opening the row or field around it.
      onClick={e => { e.preventDefault(); e.stopPropagation(); show(); }}
    >
      {children}
      {coords && createPortal(
        <span role="tooltip" style={{
          position: 'fixed', ...coords, transform: 'translate(-50%, -100%)', width: WIDTH, maxWidth: 'calc(100vw - 16px)', zIndex: 9999,
          background: 'var(--text-bright)', color: '#fff', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', lineHeight: 1.5,
          pointerEvents: 'none', boxShadow: 'var(--shadow)', whiteSpace: 'pre-line', textAlign: 'left',
        }}>
          {text}
        </span>,
        document.body,
      )}
    </span>
  );
}
