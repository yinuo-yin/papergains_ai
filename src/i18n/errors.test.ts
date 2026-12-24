import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '.';
import { DraftError } from '../services/profileDraft';
import { ideaErrorText } from '../services/ideas';
import { NoKeyError } from '../services/marketData';
import { ScreenshotError } from '../services/screenshot';

afterEach(() => setLanguage('en'));

describe('an error kept from before a language switch', () => {
  it.each([new DraftError('budget-used'), new ScreenshotError('unreadable', 'no-rows'), new NoKeyError()])(
    'is worded in the new language: %s', error => {
      const english = error.message;
      setLanguage('zh');
      expect(error.text()).not.toBe(english);
      expect(error.message).toBe(error.text());
    });

  it('covers a saved ideas error, and keeps one v5.0.0 saved as words', () => {
    const english = ideaErrorText({ code: 'daily-limit' });
    setLanguage('zh');
    expect(ideaErrorText({ code: 'daily-limit' })).not.toBe(english);
    expect(ideaErrorText('Saved words.')).toBe('Saved words.');
  });
});
