import { t } from '../../i18n';
type PanelView = 'board' | 'buddy';

const VIEWS: PanelView[] = ['board', 'buddy'];

export function PanelTabs({ active, onSelect }: { active: PanelView; onSelect: (button: HTMLElement) => void }) {
  return (
    <div role="group" aria-label={t().header.sidePanel} className="segmented" style={{ flex: 1 }}>
      {VIEWS.map(id => (
        <button key={id} aria-pressed={active === id} data-panel-tab={active === id || undefined} onClick={e => { if (id !== active) onSelect(e.currentTarget); }}>{t().header[id]}</button>
      ))}
    </div>
  );
}
