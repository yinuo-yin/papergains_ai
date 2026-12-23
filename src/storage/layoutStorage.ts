import { parseLayout, type LayoutPrefs } from '../engine/layout';

/** Device-only: listed in DEVICE_KEYS, so it is never synced or backed up. */
export const LAYOUT_KEY = 'pg:layout';

export const loadLayout = (): LayoutPrefs => parseLayout(localStorage.getItem(LAYOUT_KEY));

export function saveLayout(prefs: LayoutPrefs): void {
  localStorage.setItem(LAYOUT_KEY, JSON.stringify(prefs));
}
