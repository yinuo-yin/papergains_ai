import { describe, it, expect } from 'vitest';
import { buildChatRequest, buddyErrorMessage, isAcknowledged, ackValue, buddyAccess, BUDDY_NOTICE_VERSION } from './buddyChat';

describe('buddy chat helpers', () => {
  it('builds the request with context, history and the trimmed new question', () => {
    const turns = [{ role: 'user' as const, content: 'hi' }, { role: 'assistant' as const, content: 'hello' }];
    expect(buildChatRequest('ctx', turns, '  next? ')).toEqual({
      context: 'ctx',
      messages: [...turns, { role: 'user', content: 'next?' }],
    });
  });

  it('maps every server error code to a friendly message', () => {
    for (const code of ['sign-in-required', 'members-only', 'rate-limited', 'buddy-unavailable', 'too-long', 'bad-request']) {
      expect(buddyErrorMessage(code)).not.toContain(code);
    }
    expect(buddyErrorMessage('rate-limited')).toMatch(/resting/);
    expect(buddyErrorMessage('rate-limited', 40 * 60)).toMatch(/in 40 minutes/);
    expect(buddyErrorMessage('rate-limited', 5)).toMatch(/in 1 minute\./);
    expect(buddyErrorMessage('members-only', 600)).toBe(buddyErrorMessage('members-only'));
    expect(buddyErrorMessage('???')).toBe(buddyErrorMessage('buddy-unavailable'));
    expect(buddyErrorMessage(undefined)).toBe(buddyErrorMessage('buddy-unavailable'));
  });

  it('asks again only when the notice version changes', () => {
    expect(isAcknowledged(null)).toBe(false);
    expect(isAcknowledged(ackValue())).toBe(true);
    expect(isAcknowledged(ackValue(BUDDY_NOTICE_VERSION - 1))).toBe(false);
    expect(isAcknowledged(ackValue(BUDDY_NOTICE_VERSION + 1))).toBe(false);
  });

  it('only members get a live chat', () => {
    expect(buddyAccess('synced')).toBe('member');
    expect(buddyAccess('setup')).toBe('member');
    expect(buddyAccess('signed-out')).toBe('sign-in');
    expect(buddyAccess('off')).toBe('off');
    expect(buddyAccess('invite')).toBe('invite');
    expect(buddyAccess('locked')).toBe('unlock');
  });
});
