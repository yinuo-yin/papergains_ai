import { useSyncExternalStore } from 'react';
import type { LayoutPrefs } from '../engine/layout';
import { loadLayout, saveLayout } from '../storage/layoutStorage';

let prefs = loadLayout();
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

export function updateLayout(change: (current: LayoutPrefs) => LayoutPrefs): void {
  prefs = change(prefs);
  saveLayout(prefs);
  listeners.forEach(l => l());
}

export function useLayout(): LayoutPrefs {
  return useSyncExternalStore(subscribe, () => prefs);
}
