import { useState } from 'react';
import type { ActivityEntry } from '../../engine/activity';
import type { UndoResult } from '../../hooks/usePortfolio';

interface Props {
  entries: ActivityEntry[];
  undoText: string | null;
  onUndo: () => UndoResult;
}

export function RecentChanges({ entries, undoText, onUndo }: Props) {
  // Tied to the log it was shown for, so any later log change (a new entry or an undo) hides it.
  const [blocked, setBlocked] = useState<{ message: string; log: ActivityEntry[] } | null>(null);

  function undo() {
    const result = onUndo();
    setBlocked(result.ok ? null : { message: result.message, log: entries });
  }

  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Recent changes</span>
        {undoText && (
          <button
            onClick={undo}
            title={`Undo: ${undoText}`}
            style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', padding: '3px 10px', fontSize: '0.72rem', color: 'var(--text)', cursor: 'pointer' }}
          >
            Undo last change
          </button>
        )}
      </div>
      {blocked?.log === entries && (
        <p style={{ margin: 0, padding: '10px 16px', fontSize: '0.78rem', color: 'var(--loss)' }}>{blocked.message}</p>
      )}
      {entries.length === 0 ? (
        <p style={{ margin: 0, padding: '14px 16px', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          Trades, edits, removals, renames and imports show up here.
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
