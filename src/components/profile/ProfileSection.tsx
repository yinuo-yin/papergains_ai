import type { ProfileAnswers } from '../../types';

const TEXTAREA: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '8px 10px',
  fontSize: '0.82rem',
  color: 'var(--text-bright)',
  fontFamily: 'var(--font-body)',
  lineHeight: 1.5,
  resize: 'vertical',
  outline: 'none',
  minHeight: '56px',
  boxSizing: 'border-box',
};

const LABEL: React.CSSProperties = {
  fontSize: '0.68rem',
  color: 'var(--text-dim)',
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  display: 'block',
  marginBottom: '4px',
};

function fmtDate(ts: number): string | null {
  if (!ts) return null;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface ProfileSectionProps {
  title: string;
  answers: ProfileAnswers;
  showStyle?: boolean;
  onChange: (patch: Partial<ProfileAnswers>) => void;
  onBlur: (patch: Partial<ProfileAnswers>) => void;
}

export function ProfileSection({ title, answers, showStyle = false, onChange, onBlur }: ProfileSectionProps) {
  const updated = fmtDate(answers.updatedAt);
  return (
    <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-faint)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-bright)' }}>{title}</span>
        {updated && <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>updated {updated}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div>
          <label style={LABEL}>Goal &amp; time horizon</label>
          <textarea rows={2} value={answers.goal} placeholder="e.g. Long-term wealth building, 10+ year horizon"
            style={TEXTAREA}
            onChange={e => onChange({ goal: e.target.value })}
            onBlur={e => onBlur({ goal: e.target.value })}
          />
        </div>
        {showStyle && (
          <div>
            <label style={LABEL}>Investing style &amp; risk tolerance</label>
            <textarea rows={2} value={answers.style} placeholder="e.g. Moderate — comfortable with volatility on individual stocks, want some stability via ETFs"
              style={TEXTAREA}
              onChange={e => onChange({ style: e.target.value })}
              onBlur={e => onBlur({ style: e.target.value })}
            />
          </div>
        )}
        <div>
          <label style={LABEL}>Rules &amp; limits</label>
          <textarea rows={2} value={answers.rules} placeholder="e.g. No leverage, keep single positions under 10%, no selling within 30 days"
            style={TEXTAREA}
            onChange={e => onChange({ rules: e.target.value })}
            onBlur={e => onBlur({ rules: e.target.value })}
          />
        </div>
        <div>
          <label style={LABEL}>Anything else (optional)</label>
          <textarea rows={1} value={answers.other} placeholder="e.g. Currently overweight tech intentionally — open to trimming if concentration exceeds 65%"
            style={{ ...TEXTAREA, minHeight: '36px' }}
            onChange={e => onChange({ other: e.target.value })}
            onBlur={e => onBlur({ other: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
