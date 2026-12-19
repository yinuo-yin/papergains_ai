import type { AccountAliases } from '../engine/accountNames';

export const ALIASES_KEY = 'pg:me:account-aliases';
const VERSION = 1;

export function loadAccountAliases(): AccountAliases {
  try {
    const raw = localStorage.getItem(ALIASES_KEY);
    const parsed = raw ? JSON.parse(raw) as { v?: number; aliases?: Record<string, unknown> } : null;
    if (parsed?.v !== VERSION || !parsed.aliases || typeof parsed.aliases !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed.aliases).filter(([, to]) => typeof to === 'string')) as AccountAliases;
  } catch {
    return {};
  }
}

export function saveAccountAliases(aliases: AccountAliases): void {
  if (Object.keys(aliases).length === 0) return clearAccountAliases();
  localStorage.setItem(ALIASES_KEY, JSON.stringify({ v: VERSION, aliases }));
}

export function clearAccountAliases(): void {
  localStorage.removeItem(ALIASES_KEY);
}
