import { TAB_SECTIONS, toggleSection, type TabId } from '../../engine/layout';
import { updateLayout, useLayout } from '../../hooks/useLayout';
import { Icon } from '../ui/Icon';
import { Popover } from '../ui/Popover';
import { t } from '../../i18n';

/** Picks which sections the current tab shows. */
export function CustomizeMenu({ tab }: { tab: TabId }) {
  const { hidden } = useLayout();
  return (
    <Popover label={<><Icon name="sliders" size={16} />{t().header.customize}</>}>
        <fieldset className="card popover-panel" style={{ position: 'absolute', left: 0, top: '46px', zIndex: 20, width: '232px', margin: 0, padding: '10px 16px', boxShadow: 'var(--shadow)' }}>
          <legend className="sr-only">{t().header.showOnPage}</legend>
          <p aria-hidden="true" style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>{t().header.showOnPage}</p>
          {TAB_SECTIONS[tab].map(id => (
            <label key={id} style={{ display: 'flex', alignItems: 'center', gap: '10px', minHeight: '38px', cursor: 'pointer' }}>
              <input type="checkbox" checked={!hidden.includes(id)} onChange={() => updateLayout(p => toggleSection(p, 'hidden', id))} style={{ width: '17px', height: '17px', accentColor: 'var(--accent)' }} />
              {t().sections[id]}
            </label>
          ))}
        </fieldset>
    </Popover>
  );
}
