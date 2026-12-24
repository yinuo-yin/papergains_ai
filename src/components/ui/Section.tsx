import { useId } from 'react';
import { toggleSection, type SectionId } from '../../engine/layout';
import { updateLayout, useLayout } from '../../hooks/useLayout';
import { Icon } from './Icon';
import { t } from '../../i18n';

interface Props {
  id: SectionId;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** A white card that collapses from its title and disappears when hidden in Customize. */
export function Section({ id, meta, actions, children }: Props) {
  const { collapsed, hidden } = useLayout();
  const bodyId = useId();
  if (hidden.includes(id)) return null;
  const open = !collapsed.includes(id);
  return (
    <section className="card" aria-label={t().sections[id]} style={{ minWidth: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', padding: '10px 20px' }}>
        <h2 style={{ flex: '1 1 180px', margin: 0 }}>
          <button
            onClick={() => updateLayout(p => toggleSection(p, 'collapsed', id))}
            aria-expanded={open}
            aria-controls={bodyId}
            style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', minHeight: '40px', padding: 0, border: 0, background: 'none', textAlign: 'left', cursor: 'pointer' }}
          >
            <Icon name="down" style={{ color: 'var(--text-dim)', transform: open ? undefined : 'rotate(-90deg)' }} />
            <span style={{ flexShrink: 0, fontSize: '16px', fontWeight: 700 }}>{t().sections[id]}</span>
            {meta && <span style={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: '13px', color: 'var(--text-dim)' }}>{meta}</span>}
          </button>
        </h2>
        {actions && <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>{actions}</div>}
      </div>
      <div id={bodyId} hidden={!open}>{open && children}</div>
    </section>
  );
}
