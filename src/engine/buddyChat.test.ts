import { describe, it, expect } from 'vitest';
import {
  buildChatRequest, buddyErrorMessage, isAcknowledged, ackValue, buddyAccess, BUDDY_NOTICE_VERSION,
  splitTryLine, loadShareAmounts, saveShareAmounts, emptyChat, clearChat, askChat, prefillChat, stopChat, answerChat, failChat,
} from './buddyChat';

describe('buddy chat helpers', () => {
  it('builds the request with context, history and the trimmed new question', () => {
    const turns = [{ role: 'user' as const, content: 'hi' }, { role: 'assistant' as const, content: 'hello' }];
    expect(buildChatRequest('ctx', turns, 'q', 'gemini')).toMatchObject({ ai: 'gemini' });
    expect(buildChatRequest('ctx', turns, 'q')).not.toHaveProperty('ai');
    expect(buildChatRequest('ctx', turns, '  next? ')).toEqual({
      language: 'en',
      context: 'ctx',
      messages: [...turns, { role: 'user', content: 'next?' }],
    });
  });

  it('maps every server error code to a friendly message', () => {
    for (const code of ['sign-in-required', 'members-only', 'rate-limited', 'buddy-unavailable', 'too-long', 'bad-request']) {
      expect(buddyErrorMessage(code)).not.toContain(code);
    }
    expect(buddyErrorMessage('budget-used')).toMatch(/this month's budget/);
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

describe('buddy conversation', () => {
  const asked = askChat({ ...emptyChat(), draft: 'typed', includeProfile: true }, 'hi');

  it('adds the question and answer, keeping the checkbox', () => {
    expect(asked.draft).toBe('');
    const done = answerChat(asked, asked.id, 'hello');
    expect(done.turns).toEqual([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }]);
    expect(done.pending).toBeNull();
    expect(done.includeProfile).toBe(true);
  });

  it('prefills a ticker-only question over unsent text without sending it', () => {
    const chat = { ...emptyChat(), draft: 'unsent' };
    expect(prefillChat(chat, 'VTI')).toEqual({ ...chat, draft: 'What should I know about VTI in my portfolio?' });
    expect(prefillChat(chat, 'LLY', false).draft).toBe('What should I know about LLY before adding it to my portfolio?');
  });

  it('keeps a failed question for Retry', () => {
    const error = () => 'resting';
    expect(failChat(asked, asked.id, error)).toMatchObject({ error, failed: 'hi', pending: null, turns: [] });
  });

  it('clears everything', () => {
    const full = { ...answerChat(asked, asked.id, 'hello'), draft: 'unsent' };
    expect(clearChat(full)).toEqual(emptyChat(full.id + 1));
  });

  it('ignores a reply that arrives after a clear, even with a new question waiting', () => {
    const next = askChat(clearChat(asked), 'new');
    expect(answerChat(next, asked.id, 'old')).toBe(next);
    expect(failChat(next, asked.id, () => 'old')).toBe(next);
  });

  it('ignores a reply to a stopped question', () => {
    const stopped = stopChat(asked);
    expect(answerChat(stopped, asked.id, 'late')).toBe(stopped);
  });
});

describe('amounts switch', () => {
  it('is on until switched off', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    expect(loadShareAmounts(storage)).toBe(true);
    saveShareAmounts(false, storage);
    expect(loadShareAmounts(storage)).toBe(false);
  });
});

describe('the hidden try line', () => {
  it('is removed, and gives its tickers, five at most', () => {
    expect(splitTryLine('Add to MSFT.\n\n[[try: msft, $VTI, MSFT]]')).toEqual({ text: 'Add to MSFT.', tickers: ['MSFT', 'VTI'] });
    expect(splitTryLine('x\n[[try: A, B, C, D, E, F]]\n\n*(cut)*')).toEqual({ text: 'x\n\n*(cut)*', tickers: ['A', 'B', 'C', 'D', 'E'] });
    expect(splitTryLine('买入。\n[[try：AAPL，MSFT]]').tickers).toEqual(['AAPL', 'MSFT']);
  });

  it('is hidden when wrapped in other text, or cut off part way', () => {
    expect(splitTryLine('Add. **[[try: AAPL]]**')).toEqual({ text: 'Add.', tickers: ['AAPL'] });
    for (const cut of ['[[', '[[tr', '[[try', '[[try: AAPL, MS', '[[try: AAPL]', '[[try: AAPL…']) {
      expect(splitTryLine(`Add.\n${cut}`)).toEqual({ text: 'Add.', tickers: [] });
      expect(splitTryLine(`Add.\n${cut}\n\n*(cut)*`).text).toBe('Add.\n\n*(cut)*');
    }
  });

  it('shows no buttons without one', () => {
    expect(splitTryLine('Hold AAPL and MSFT.')).toEqual({ text: 'Hold AAPL and MSFT.', tickers: [] });
  });
});
