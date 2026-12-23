// The last set of cash ideas. A cache in this browser only: not synced or backed up.
import type { Idea } from '../../api/_ideas';

const KEY = 'pg:me:ideas';
/** Both device-only (DEVICE_KEYS). */
const ACK_KEY = 'pg:ideas-ack';
const PROFILE_KEY = 'pg:ideas-profile';

export interface SavedIdeas {
  set?: { at: number; sector: string; ideas: Idea[] };
  /** The last day and holdings a set was asked for, and why it failed if it did. */
  tried?: { day: string; key: string; error?: string };
}

export function loadIdeas(): SavedIdeas {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as SavedIdeas; } catch { return {}; }
}

export const saveIdeas = (saved: SavedIdeas) => localStorage.setItem(KEY, JSON.stringify(saved));
export const clearIdeas = () => localStorage.removeItem(KEY);

export const hasIdeasConsent = () => localStorage.getItem(ACK_KEY) === '1';
export const giveIdeasConsent = () => localStorage.setItem(ACK_KEY, '1');
export const loadIdeasProfile = () => localStorage.getItem(PROFILE_KEY) === '1';
export const saveIdeasProfile = (on: boolean) => localStorage.setItem(PROFILE_KEY, on ? '1' : '0');
