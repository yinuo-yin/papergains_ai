type PanelView = 'board' | 'buddy';

const VIEWS: { id: PanelView; label: string }[] = [{ id: 'board', label: 'Board' }, { id: 'buddy', label: 'Buddy' }];

export function PanelTabs({ active, onSelect }: { active: PanelView; onSelect: (button: HTMLElement) => void }) {
  return (
    <div role="group" aria-label="Side panel" className="segmented" style={{ flex: 1 }}>
      {VIEWS.map(({ id, label }) => (
        <button key={id} aria-pressed={active === id} data-panel-tab={active === id || undefined} onClick={e => { if (id !== active) onSelect(e.currentTarget); }}>{label}</button>
      ))}
    </div>
  );
}
