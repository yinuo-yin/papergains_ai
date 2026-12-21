import type { Holding } from '../types';

/** The rows a change touched, as they were before and as the change left them. Kept in memory only. */
export interface ChangeSnapshot {
  before: Holding[];
  after: Holding[];
}

// Names arrive later from quote refreshes; they must not make a change look edited.
function sameRow(a: Holding, b: Holding): boolean {
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(k => k === 'name' || x[k] === y[k]);
}

const slot = (h: Holding) => `${h.account}|${h.ticker.toUpperCase()}`;

export function snapshotChange(prev: Holding[], next: Holding[]): ChangeSnapshot {
  const was = new Map(prev.map(h => [h.id, h]));
  const is = new Map(next.map(h => [h.id, h]));
  return {
    before: prev.filter(h => !is.has(h.id) || !sameRow(h, is.get(h.id)!)),
    after: next.filter(h => !was.has(h.id) || !sameRow(h, was.get(h.id)!)),
  };
}

/**
 * Undo is safe only while every row the change left is still there, unchanged, and no row
 * has since taken the place of one the change removed.
 */
export function canUndo(current: Holding[], { before, after }: ChangeSnapshot): boolean {
  const now = new Map(current.map(h => [h.id, h]));
  const kept = after.every(h => now.has(h.id) && sameRow(h, now.get(h.id)!));
  const taken = new Set(current.filter(h => !after.some(a => a.id === h.id)).map(slot));
  return kept && !before.some(h => taken.has(slot(h)));
}

export function undoChange(current: Holding[], { before, after }: ChangeSnapshot): Holding[] {
  const left = new Set(after.map(h => h.id));
  return [...current.filter(h => !left.has(h.id)), ...before];
}
