import type { ActivityEntry } from '../../engine/activity';

export function RecentChanges({ entries }: { entries: ActivityEntry[] }) {
  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Recent changes</span>
      </div>
      {entries.length === 0 ? (
        <p style={{ margin: 0, padding: '14px 16px', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          Trades, edits and removals show up here.
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '260px', overflowY: 'auto' }}>
          {entries.map(e => (
            <li key={e.at + e.text} style={{ display: 'flex', gap: '16px', padding: '8px 16px', borderTop: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text)' }}>
              <span style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{new Date(e.at).toLocaleDateString()}</span>
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
