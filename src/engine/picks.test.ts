import { describe, it, expect } from 'vitest';
import { isPicked, togglePick } from './picks';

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
