import { describe, it, expect } from 'vitest';
import { isPicked, togglePick } from './picks';
import { pickGroups } from '../data/profileChoices';
import { setLanguage } from '../i18n';

const A = 'I am saving for retirement.';
const B = 'My main goal is long-term growth.';

describe('togglePick', () => {
  it('adds, then removes on a second tap', () => {
    expect(togglePick('', A)).toBe(A);
    expect(togglePick(A, A)).toBe('');
    expect(togglePick('Keep it simple.', A)).toBe(`Keep it simple. ${A}`);
    expect(togglePick(`Keep it simple. ${A}`, A)).toBe('Keep it simple.');
  });

  it('swaps a rival in place and leaves typed text alone', () => {
    expect(togglePick(`${A} Also a house.`, B, [A])).toBe(`${B} Also a house.`);
  });

  it('never overwrites a sentence the member edited', () => {
    const edited = 'I am saving for retirement in Spain.';
    expect(isPicked(edited, A)).toBe(false);
    expect(togglePick(edited, B, [A])).toBe(`${edited} ${B}`);
    expect(togglePick(edited, A)).toBe(`${edited} ${A}`);
  });

  it('copes with symbols in a sentence', () => {
    const s = 'Keep any single company under 10% of my portfolio.';
    expect(togglePick(togglePick('', 'Avoid Energy / Materials companies.'), s)).toBe(`Avoid Energy / Materials companies. ${s}`);
  });
});

describe('picks in two languages', () => {
  const zh = '我在为养老存钱。';
  const rival = '我在为一笔大额支出存钱。';

  it('adds Chinese sentences without spaces and removes them again', () => {
    const both = togglePick(togglePick('', zh), rival);
    expect(both).toBe(`${zh}${rival}`);
    expect(togglePick(both, rival)).toBe(zh);
    expect(togglePick(both, zh)).toBe(rival);
  });

  it('shows and removes a pick made in the other language', () => {
    expect(isPicked(`Keep it simple. ${A}`, [zh, A])).toBe(true);
    expect(togglePick(`Keep it simple. ${A}`, [zh, A])).toBe('Keep it simple.');
    expect(togglePick(zh, [A, zh])).toBe('');
    expect(togglePick(A, [rival, 'x'], [zh, A])).toBe(rival);
  });

  it('offers every choice in both languages', () => {
    setLanguage('zh');
    const chinese = pickGroups().flatMap(g => g.options);
    setLanguage('en');
    const english = pickGroups().flatMap(g => g.options);
    expect(chinese.map(o => o.texts)).toEqual(english.map(o => [o.texts[1], o.texts[0]]));
    expect(chinese.find(o => o.label === '公用事业')?.texts).toEqual(['回避公用事业类公司。', 'Avoid Utilities companies.']);
  });
});
