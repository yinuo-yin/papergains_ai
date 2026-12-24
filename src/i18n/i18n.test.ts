import { describe, it, expect } from 'vitest';
import { en } from './en';
import { zh } from './zh';
import { initialLanguage, setLanguage, t } from '.';

type Leaf = [path: string, value: unknown];

const leaves = (value: unknown, path = ''): Leaf[] => (value && typeof value === 'object'
  ? Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k))
  : [[path, value]]);

// Nothing is shown to members, so there is nothing to say.
const BLANK = ['buddy.locked.member'];

describe('dictionaries', () => {
  it('have the same entries, of the same kind, and none empty', () => {
    const kinds = (dict: unknown) => leaves(dict).map(([path, v]) => `${path}:${typeof v}`);
    expect(kinds(zh)).toEqual(kinds(en));
    for (const dict of [en, zh]) {
      for (const [path, v] of leaves(dict)) {
        if (BLANK.includes(path)) continue;
        const text = typeof v === 'function' ? v(...Array(6).fill(['1'])) : v;
        expect(String(text).trim(), path).not.toBe('');
      }
    }
  });
});

describe('language', () => {
  it('uses the saved choice, else the browser language, with any Chinese as Simplified', () => {
    expect(initialLanguage(null, 'zh-CN')).toBe('zh');
    expect(initialLanguage(null, 'zh-TW')).toBe('zh');
    expect(initialLanguage(null, 'fr-FR')).toBe('en');
    expect(initialLanguage(null, undefined)).toBe('en');
    expect(initialLanguage('en', 'zh-CN')).toBe('en');
    expect(initialLanguage('zh', 'en-US')).toBe('zh');
    expect(initialLanguage('nonsense', 'en-US')).toBe('en');
  });

  it('switches what t() returns', () => {
    setLanguage('zh');
    expect(t().common.cancel).toBe(zh.common.cancel);
    setLanguage('en');
    expect(t().common.cancel).toBe('Cancel');
  });
});
