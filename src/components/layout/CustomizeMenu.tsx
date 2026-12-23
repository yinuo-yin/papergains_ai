import { useEffect, useRef, useState } from 'react';
import { SECTION_LABELS, TAB_SECTIONS, toggleSection, type TabId } from '../../engine/layout';
import { updateLayout, useLayout } from '../../hooks/useLayout';
import { Icon } from '../ui/Icon';

/** Picks which sections the current tab shows. */
export function CustomizeMenu({ tab }: { tab: TabId }) {
  const { hidden } = useLayout();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={root} style={{ position: 'relative' }} onKeyDown={e => { if (e.key === 'Escape' && open) { setOpen(false); button.current?.focus(); } }}>
      <button ref={button} className="btn" aria-expanded={open} onClick={() => setOpen(v => !v)}><Icon name="sliders" size={16} />Customize</button>
      {open && (
        <fieldset className="card" style={{ position: 'absolute', left: 0, top: '46px', zIndex: 20, width: '232px', margin: 0, padding: '10px 16px', boxShadow: 'var(--shadow)' }}>
          <legend className="sr-only">Show on this page</legend>
          <p aria-hidden="true" style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>Show on this page</p>
          {TAB_SECTIONS[tab].map(id => (
            <label key={id} style={{ display: 'flex', alignItems: 'center', gap: '10px', minHeight: '38px', cursor: 'pointer' }}>
              <input type="checkbox" checked={!hidden.includes(id)} onChange={() => updateLayout(p => toggleSection(p, 'hidden', id))} style={{ width: '17px', height: '17px', accentColor: 'var(--accent)' }} />
              {SECTION_LABELS[id]}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
