import { describe, it, expect } from 'vitest';
import { isShown } from './isShown';

const el = (rects: number, checkVisibility?: () => boolean) =>
  ({ checkVisibility, getClientRects: () => ({ length: rects }) }) as unknown as Element;

describe('isShown', () => {
  it('asks the browser when it can', () => expect(isShown(el(1, () => false))).toBe(false));
  it('falls back to layout boxes', () => {
    expect(isShown(el(1))).toBe(true);
    expect(isShown(el(0))).toBe(false);
  });
});
