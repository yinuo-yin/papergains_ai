import { describe, it, expect } from 'vitest';
import { CHAT_LIMITS, makeChatLimiter } from './_chatLimits';

const MIN = 60_000;

function setup() {
  let now = 1_000_000;
  const begin = makeChatLimiter(() => now);
  const advance = (ms: number) => { now += ms; };
  /** A finished request: begin, then release. */
  const ask = (uid: string) => { const p = begin(uid); if (p.ok) p.done(); return p; };
  return { begin, advance, ask };
}

describe('chat limiter', () => {
  it('allows one request at a time per member, and frees the slot when done', () => {
    const { begin, advance } = setup();
    const first = begin('a');
    expect(first.ok).toBe(true);
    expect(begin('a')).toMatchObject({ ok: false, retryAfterS: 5 });
    expect(begin('b').ok).toBe(true);
    if (first.ok) first.done();
    advance(1000);
    expect(begin('a').ok).toBe(true);
  });

  it('refuses the 21st request in an hour, and says when the oldest one leaves the window', () => {
    const { ask, advance } = setup();
    for (let i = 0; i < CHAT_LIMITS.perHour; i++) { expect(ask('a').ok).toBe(true); advance(MIN); }
    // One ask a minute, so the oldest is 20 minutes old and leaves the window in 40.
    expect(ask('a')).toEqual({ ok: false, retryAfterS: 40 * 60 });
    advance(40 * MIN);
    expect(ask('a').ok).toBe(true);
  });

  it('counts members separately', () => {
    const { ask } = setup();
    for (let i = 0; i < CHAT_LIMITS.perHour; i++) ask('a');
    expect(ask('a').ok).toBe(false);
    expect(ask('b').ok).toBe(true);
  });

  it('enforces the daily limit across hours', () => {
    const { ask, advance } = setup();
    for (let i = 0; i < CHAT_LIMITS.perDay; i++) { expect(ask('a').ok).toBe(true); advance(21 * MIN); }
    // 60 asks 21 minutes apart: the hourly window is clear, the day is full.
    const refused = ask('a');
    expect(refused.ok).toBe(false);
    expect(refused).toMatchObject({ retryAfterS: expect.any(Number) });
    advance(24 * 60 * MIN);
    expect(ask('a').ok).toBe(true);
  });

  it('does not count refused requests, so waiting out the window restores the full allowance', () => {
    const { ask, begin, advance } = setup();
    const first = begin('a');
    for (let i = 0; i < 10; i++) expect(begin('a').ok).toBe(false); // busy refusals
    if (first.ok) first.done();
    for (let i = 1; i < CHAT_LIMITS.perHour; i++) ask('a');
    for (let i = 0; i < 10; i++) expect(ask('a').ok).toBe(false); // hourly refusals
    advance(60 * MIN);
    for (let i = 0; i < CHAT_LIMITS.perHour; i++) expect(ask('a').ok).toBe(true);
  });

  it('keeps limiting correctly after more than 500 members have asked (the oldest are forgotten)', () => {
    const { ask } = setup();
    for (let i = 0; i < 600; i++) ask(`m${i}`);
    for (let i = 0; i < CHAT_LIMITS.perHour; i++) ask('m599');
    expect(ask('m599').ok).toBe(false); // recent members keep their counts
    for (let i = 0; i < CHAT_LIMITS.perHour; i++) ask('m0');
    expect(ask('m0').ok).toBe(false);
  });
});
