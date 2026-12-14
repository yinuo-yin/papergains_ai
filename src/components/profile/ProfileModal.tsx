import { useEffect, useState } from 'react';
import type { ProfileAnswers, UserProfile } from '../../types';
import { ProfileSection } from './ProfileSection';

interface Props {
  profile: UserProfile;
  accounts: string[];
  onUpdateGlobal: (patch: Partial<ProfileAnswers>) => void;
  onUpdateAccount: (account: string, patch: Partial<ProfileAnswers>) => void;
  onClose: () => void;
}

const EMPTY: ProfileAnswers = { goal: '', style: '', rules: '', other: '', updatedAt: 0 };

const SECTION_TITLE: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 600,
  color: 'var(--text-bright)',
  letterSpacing: '-0.01em',
  margin: '0 0 12px',
};

export function ProfileModal({ profile, accounts, onUpdateGlobal, onUpdateAccount, onClose }: Props) {
  const [globalDraft, setGlobalDraft] = useState<ProfileAnswers>(profile.global ?? EMPTY);
  const [accountDrafts, setAccountDrafts] = useState<Record<string, ProfileAnswers>>(() => {
    const d: Record<string, ProfileAnswers> = {};
    for (const acct of accounts) d[acct] = profile.accounts[acct] ?? EMPTY;
    return d;
  });

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '14px', width: '100%', maxWidth: '560px', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 16px 48px rgba(30,26,20,0.18)', position: 'relative' }}>

        <button onClick={onClose} style={{ position: 'absolute', top: '16px', right: '16px', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', padding: '4px', lineHeight: 1 }}>×</button>

        <div style={{ padding: '28px 28px 0' }}>
          <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-bright)', letterSpacing: '-0.02em', paddingRight: '28px' }}>
            Investment Profile
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            Included verbatim in every Claude prompt. Edit anytime — saved automatically on blur.
          </p>
        </div>

        <div style={{ padding: '0 28px 28px' }}>
          <p style={SECTION_TITLE}>Global (cross-account)</p>
          <ProfileSection
            title="Philosophy & style"
            answers={globalDraft}
            showStyle
            onChange={patch => setGlobalDraft(prev => ({ ...prev, ...patch }))}
            onBlur={patch => onUpdateGlobal(patch)}
          />

          {accounts.length > 0 && (
            <>
              <p style={{ ...SECTION_TITLE, marginTop: '20px' }}>Per account</p>
              {accounts.map(acct => (
                <ProfileSection
                  key={acct}
                  title={acct}
                  answers={accountDrafts[acct] ?? EMPTY}
                  onChange={patch => setAccountDrafts(prev => ({ ...prev, [acct]: { ...prev[acct], ...patch } }))}
                  onBlur={patch => onUpdateAccount(acct, patch)}
                />
              ))}
            </>
          )}

          <p style={{ marginTop: '8px', fontSize: '0.72rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
            Profile is stored only in your browser and is never cleared when you update or remove accounts.
          </p>
        </div>
      </div>
    </div>
  );
}
