/**
 * Per-member limits for /api/chat so a few members cannot drain the prepaid AI credit: one request at a
 * time, 20 an hour, 60 a day. Memory is per serverless instance, so this is best-effort; the prepaid
 * balance (auto-reload off) is the hard backstop. Counts are keyed by the verified uid and hold no message text.
 */
export const CHAT_LIMITS = { perHour: 20, perDay: 60 };

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const BUSY_RETRY_S = 5;
const MEMBERS_MAX = 500;

export type ChatPermit = { ok: true; done: (failed?: boolean) => void } | { ok: false; retryAfterS: number };

/** Seconds until the oldest of `times` leaves a window of `windowMs`, once `limit` is reached; 0 while there is room. */
function waitFor(times: number[], limit: number, windowMs: number, now: number): number {
  const inWindow = times.filter(t => now - t < windowMs);
  return inWindow.length < limit ? 0 : Math.ceil((inWindow[inWindow.length - limit] + windowMs - now) / 1000);
}

/**
 * With `attemptsPerDay`, a request finished as failed no longer counts toward `perDay`, only toward that
 * looser cap and the hourly one.
 */
export function makeChatLimiter(clock: () => number = Date.now, limits: typeof CHAT_LIMITS & { attemptsPerDay?: number } = CHAT_LIMITS) {
  const asks = new Map<string, { at: number; failed?: boolean }[]>();
  const busy = new Set<string>();

  return function begin(uid: string): ChatPermit {
    const now = clock();
    if (busy.has(uid)) return { ok: false, retryAfterS: BUSY_RETRY_S };
    const recent = (asks.get(uid) ?? []).filter(a => now - a.at < DAY_MS);
    const times = recent.map(a => a.at);
    const counted = recent.filter(a => !a.failed).map(a => a.at);
    const retryAfterS = Math.max(
      waitFor(times, limits.perHour, HOUR_MS, now),
      waitFor(counted, limits.perDay, DAY_MS, now),
      waitFor(times, limits.attemptsPerDay ?? limits.perDay, DAY_MS, now),
    );
    if (retryAfterS > 0) return { ok: false, retryAfterS };
    if (!asks.has(uid) && asks.size >= MEMBERS_MAX) asks.delete(asks.keys().next().value!);
    const ask: { at: number; failed?: boolean } = { at: now };
    asks.set(uid, [...recent, ask]);
    busy.add(uid);
    return { ok: true, done: failed => { ask.failed = failed; busy.delete(uid); } };
  };
}
