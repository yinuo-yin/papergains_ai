import { useCallback, useState } from 'react';
import type { UserProfile, ProfileAnswers } from '../types';
import { loadProfile, saveProfile } from '../storage/profileStorage';

function blankAnswers(): ProfileAnswers {
  return { goal: '', style: '', rules: '', other: '', updatedAt: Date.now() };
}

export function useProfile() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());

  const updateGlobal = useCallback((patch: Partial<ProfileAnswers>) => {
    setProfile(prev => {
      const next: UserProfile = {
        ...prev,
        global: { ...blankAnswers(), ...prev.global, ...patch, updatedAt: Date.now() },
      };
      saveProfile(next);
      return next;
    });
  }, []);

  const updateAccount = useCallback((account: string, patch: Partial<ProfileAnswers>) => {
    setProfile(prev => {
      const next: UserProfile = {
        ...prev,
        accounts: {
          ...prev.accounts,
          [account]: { ...blankAnswers(), ...prev.accounts[account], ...patch, updatedAt: Date.now() },
        },
      };
      saveProfile(next);
      return next;
    });
  }, []);

  const renameAccount = useCallback((from: string, to: string) => {
    setProfile(prev => {
      if (!prev.accounts[from]) return prev;
      const { [from]: answers, ...rest } = prev.accounts;
      const next: UserProfile = { ...prev, accounts: { ...rest, [to]: answers } };
      saveProfile(next);
      return next;
    });
  }, []);

  return { profile, updateGlobal, updateAccount, renameAccount };
}
