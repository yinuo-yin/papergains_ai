import { useState } from 'react';
import type { ProfileAnswers, UserProfile } from '../../types';
import { ProfileSection } from './ProfileSection';
import { Modal } from '../ui/Modal';

interface Props {
  profile: UserProfile;
  accounts: string[];
  onUpdateGlobal: (patch: Partial<ProfileAnswers>) => void;
  onUpdateAccount: (account: string, patch: Partial<ProfileAnswers>) => void;
  onClose: () => void;
}

const EMPTY: ProfileAnswers = { goal: '', style: '', rules: '', other: '', updatedAt: 0 };

const SECTION_TITLE: React.CSSProperties = {
  fontSize: '14px',
  fontWeight: 700,
  color: 'var(--text-bright)',
  margin: '0 0 12px',
};

export function ProfileModal({ profile, accounts, onUpdateGlobal, onUpdateAccount, onClose }: Props) {
  const [globalDraft, setGlobalDraft] = useState<ProfileAnswers>(profile.global ?? EMPTY);
  const [accountDrafts, setAccountDrafts] = useState<Record<string, ProfileAnswers>>(() => {
    const d: Record<string, ProfileAnswers> = {};
    for (const acct of accounts) d[acct] = profile.accounts[acct] ?? EMPTY;
    return d;
  });

  return (
    <Modal title="Investment profile" maxWidth={560} onClose={onClose}>
        <div>
          <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            Included verbatim in every Claude prompt. Edit anytime — saved automatically on blur.
          </p>
        </div>

        <div>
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

          <p style={{ marginTop: '8px', fontSize: '13px', color: 'var(--text-dim)' }}>
            Profile is stored only in your browser and is never cleared when you update or remove accounts.
          </p>
        </div>
    </Modal>
  );
}
