// The last set of cash ideas for each scope (all accounts, or one). A cache in this browser only: not synced or backed up.
import type { Idea } from '../../api/_ideas';

const KEY = 'pg:me:ideas';
/** Both device-only (DEVICE_KEYS). */
const ACK_KEY = 'pg:ideas-ack';
const PROFILE_KEY = 'pg:ideas-profile';

export interface IdeaError { code: string; reason?: string }

export interface SavedIdeas {
  set?: { at: number; sector: string; ideas: Idea[] };
  /** The last day and holdings a set was asked for, and why it failed if it did. Up to v5.0.0 the reason was saved as words. */
  tried?: { day: string; key: string; error?: IdeaError | string };
}

interface Store {
  scopes: Record<string, SavedIdeas>;
  /** When this device's recent asks were made, for the count of sets left. */
  asks: number[];
}

function load(): Store {
  try {
    const { scopes, asks = [], ...old } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Store> & SavedIdeas;
    // Up to v4.5.0 the one saved set was for all accounts.
    return { scopes: scopes ?? (old.tried ? { all: old } : {}), asks };
  } catch { return { scopes: {}, asks: [] }; }
}

const save = (store: Store) => localStorage.setItem(KEY, JSON.stringify(store));

export const loadIdeas = (scope: string): SavedIdeas => load().scopes[scope] ?? {};
export const saveIdeas = (scope: string, saved: SavedIdeas) => {
  const store = load();
  save({ ...store, scopes: { ...store.scopes, [scope]: saved } });
};
/** Moves an account's ideas to its new name, replacing any left under that name. */
export const renameIdeas = (from: string, to: string) => {
  const store = load();
  const { [from]: moved, ...scopes } = store.scopes;
  delete scopes[to];
  save({ ...store, scopes: moved ? { ...scopes, [to]: moved } : scopes });
};
/** Removes these scopes' ideas and returns them, so an undo can put them back. */
export const takeIdeas = (scopes: string[]): Record<string, SavedIdeas> => {
  const store = load();
  const taken = Object.fromEntries(scopes.flatMap(s => (store.scopes[s] ? [[s, store.scopes[s]]] : [])));
  if (Object.keys(taken).length === 0) return taken;
  scopes.forEach(s => delete store.scopes[s]);
  save(store);
  return taken;
};
export const savedIdeaSets = () => Object.values(load().scopes).flatMap(s => s.set ?? []);
export const savedIdeaTickers = () => savedIdeaSets().flatMap(s => s.ideas.map(i => i.ticker));
export const loadIdeaAsks = () => load().asks;
export const saveIdeaAsks = (asks: number[]) => save({ ...load(), asks });
export const clearIdeas = () => localStorage.removeItem(KEY);

export const hasIdeasConsent = () => localStorage.getItem(ACK_KEY) === '1';
export const giveIdeasConsent = () => localStorage.setItem(ACK_KEY, '1');
export const loadIdeasProfile = () => localStorage.getItem(PROFILE_KEY) === '1';
export const saveIdeasProfile = (on: boolean) => localStorage.setItem(PROFILE_KEY, on ? '1' : '0');
