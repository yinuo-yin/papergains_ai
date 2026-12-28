// The app's two languages. `t()` returns the words for the one in use; the choice stays on this device.
import { useCallback, useState, useSyncExternalStore } from 'react';
import { formatRevenue } from '../engine/earnings';
import { en, type Messages } from './en';
import { zh } from './zh';
import type { Language } from '../../api/_language';

export type { Language, Messages };

/** Device-only (DEVICE_KEYS). */
export const LANGUAGE_KEY = 'pg:language';
export const DICTIONARIES: Record<Language, Messages> = { en, zh };

/** The saved choice, else the browser's language: any Chinese gets Simplified. */
export function initialLanguage(saved: string | null, browser: string | undefined): Language {
  if (saved === 'en' || saved === 'zh') return saved;
  return browser?.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

function savedLanguage(): string | null {
  try { return localStorage.getItem(LANGUAGE_KEY); } catch { return null; }
}

let language = initialLanguage(savedLanguage(), globalThis.navigator?.language);
const listeners = new Set<() => void>();

function markDocument() {
  // Typed by hand: the api tests type-check this file without the DOM library.
  const { document } = globalThis as { document?: { documentElement: { lang: string } } };
  if (document) document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
}
markDocument();

export const getLanguage = () => language;
export const t = (): Messages => DICTIONARIES[language];

export function setLanguage(next: Language) {
  language = next;
  try { localStorage.setItem(LANGUAGE_KEY, next); } catch { /* private browsing: the choice lasts until reload */ }
  markDocument();
  listeners.forEach(l => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Re-renders the caller, and so everything below it, when the language changes. */
export const useLanguage = () => useSyncExternalStore(subscribe, getLanguage);

/** Words picked when called, so a message kept on screen follows the language. */
export type Text = () => string;

/** An error whose message is worded when read. */
export class TextError extends Error {
  readonly text: Text;
  constructor(text: Text) {
    super();
    this.text = text;
    Object.defineProperty(this, 'message', { get: text });
  }
}

/** State for a message on screen, worded at each render. */
export function useMessage() {
  const [text, set] = useState<Text | null>(null);
  // Wrapped, or React would take the function for an updater.
  const setText = useCallback((next: Text | null) => set(() => next), []);
  return [text?.() ?? null, setText] as const;
}

/** For dates and numbers. */
export const locale = () => (language === 'zh' ? 'zh-CN' : 'en-US');

/** Money is always USD, written with "$" in both languages. */
export const usd = (n: number, digits?: Pick<Intl.NumberFormatOptions, 'minimumFractionDigits' | 'maximumFractionDigits'>) =>
  n.toLocaleString(locale(), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', ...digits });

export const sectorName = (sector: string): string => (t().sectors as Record<string, string>)[sector] ?? sector;
/** The demo's cash line is named in English in its data; any other name shows as saved. */
export const holdingName = (name: string): string => (name === en.common.sampleCash ? t().common.sampleCash : name);
export const assetTypeName = (type: string): string => (t().assetTypes as Record<string, string>)[type] ?? type;

/** Built-in drawdown tiers are translated; a tier the user renamed shows as typed. */
export const tierName = (label: string): string => (t().signals.tierNames as Record<string, string>)[label] ?? label;

/** Revenue with Chinese large-number units; other amounts and English use the shared format. */
export function localRevenue(v: number | null): string {
  if (v == null || getLanguage() !== 'zh' || Math.abs(v) < 1e8) return formatRevenue(v);
  return Math.abs(v) >= 1e12 ? `$${(v / 1e12).toFixed(2)}万亿` : `$${(v / 1e8).toFixed(1)}亿`;
}
