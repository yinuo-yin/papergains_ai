import { describe, it, expect } from 'vitest';
import { mixLine } from './ideas';

describe('mixLine', () => {
  it('says plainly how the sector share would move', () => {
    expect(mixLine({ label: 'Utilities', before: 0, after: 4.2 })).toBe('Putting the chosen cash here would take Utilities from 0% to 4% of your portfolio.');
  });
  it('says when the cash is too small to change the mix', () => {
    expect(mixLine({ label: 'Healthcare', before: 0, after: 0.05 })).toBe('The chosen cash is too small to change your Healthcare share (0% of your portfolio).');
  });
});
