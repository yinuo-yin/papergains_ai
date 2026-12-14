import type { UserProfile } from '../types';

const KEY = 'pg:me:profile';

const EMPTY: UserProfile = { global: null, accounts: {} };

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return EMPTY;
  }
}

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem(KEY, JSON.stringify(profile));
}
