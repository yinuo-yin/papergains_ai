import { authHeaders } from './marketData';
import { hasIdeasConsent, loadIdeas, saveIdeas } from '../storage/ideasStorage';
import type { Idea, IdeaRequest } from '../../api/_ideas';

const MESSAGES: Record<string, string> = {
  'sign-in-required': 'Please sign in again to get ideas.',
  'members-only': 'Ideas are for invited members.',
  'bad-request': "Your portfolio couldn't be sent for ideas.",
  'too-long': 'There is too much to send. Try again without your profile text.',
  'rate-limited': 'The service is busy. Please try again in a minute.',
  'daily-limit': "You've had today's 5 sets of ideas. Please try again tomorrow.",
  unreadable: 'No usable ideas came back. Please try again.',
  'budget-used': "This month's AI budget is used up. It's back once the owner adds credit.",
  unavailable: 'Ideas are unavailable right now. Please try again later.',
};

function message(code = 'unavailable', reason?: string): string {
  const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? ` (code: ${reason})` : '';
  return (MESSAGES[code] ?? MESSAGES.unavailable) + detail;
}

async function request(body: IdeaRequest): Promise<{ ideas: Idea[] } | { error: string }> {
  try {
    const res = await fetch('/api/ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify(body),
    });
    const reply = await res.json().catch(() => ({})) as { ideas?: Idea[]; error?: string; retryAfter?: number; reason?: string };
    if (res.ok && reply.ideas) return { ideas: reply.ideas };
    // A wait of over a minute is the daily limit; a short one is a request still in progress.
    const code = reply.error === 'rate-limited' && (reply.retryAfter ?? 0) > 60 ? 'daily-limit' : reply.error;
    return { error: message(code, reply.reason ?? (reply.error ? undefined : `http-${res.status}`)) };
  } catch {
    return { error: message('unavailable', 'no-connection') };
  }
}

let pending: Promise<void> | null = null;

/** The request on its way, if any: it outlives the view that started it. */
export const pendingIdeas = () => pending;

/** Asks once and saves what comes back. `tried` is written first, so a reload does not ask again. */
export function fetchIdeas(body: IdeaRequest, day: string, key: string): Promise<void> {
  if (pending || !hasIdeasConsent()) return pending ?? Promise.resolve();
  saveIdeas({ ...loadIdeas(), tried: { day, key } });
  pending = request(body).then(result => {
    pending = null;
    const saved = loadIdeas();
    // Data cleared while waiting: keep nothing.
    if (saved.tried?.key !== key) return;
    saveIdeas('ideas' in result
      ? { ...saved, set: { at: Date.now(), sector: body.sector, ideas: result.ideas } }
      : { ...saved, tried: { day, key, error: result.error } });
  });
  return pending;
}
