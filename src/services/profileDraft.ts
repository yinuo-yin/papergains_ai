import { authHeaders } from './marketData';
import { ANSWER_KEYS, looksSensitive, type DraftAnswers, type ProfileDraft } from '../../api/_profileDraft';

/** Device-only (DEVICE_KEYS). */
export const DRAFT_ACK_KEY = 'pg:profile-draft-ack';

export const hasDraftConsent = () => localStorage.getItem(DRAFT_ACK_KEY) === '1';
export const giveDraftConsent = () => localStorage.setItem(DRAFT_ACK_KEY, '1');

const MESSAGES: Record<string, string> = {
  'sign-in-required': 'Please sign in again to get a draft.',
  'members-only': 'AI help is for invited members.',
  'bad-request': 'Write at least one answer, then try again.',
  'too-long': 'One of your answers is too long. Please shorten it.',
  sensitive: 'Please take out dollar amounts and long numbers, such as account numbers. Nothing was sent.',
  'rate-limited': 'The service is busy. Please try again in a minute.',
  'daily-limit': "You've had today's 5 drafts. Please try again tomorrow.",
  unreadable: 'No usable draft came back. Please try again.',
  'budget-used': "This month's AI budget is used up. It's back once the owner adds credit.",
  unavailable: 'AI help is unavailable right now. You can still fill in the boxes yourself.',
};

export class DraftError extends Error {
  constructor(code: string, reason?: string) {
    const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? ` (code: ${reason})` : '';
    super((MESSAGES[code] ?? MESSAGES.unavailable) + detail);
  }
}

/** Sends the typed answers and nothing else. Nothing leaves before consent, signed out, or with an amount in it. */
export async function fetchDraft(answers: DraftAnswers): Promise<ProfileDraft> {
  if (!hasDraftConsent()) throw new DraftError('unavailable');
  if (ANSWER_KEYS.some(k => looksSensitive(answers[k]))) throw new DraftError('sensitive');
  const auth = await authHeaders();
  if (!('Authorization' in auth)) throw new DraftError('sign-in-required');
  const res = await fetch('/api/profile-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth },
    body: JSON.stringify(Object.fromEntries(ANSWER_KEYS.map(k => [k, answers[k]]))),
  }).catch(() => { throw new DraftError('unavailable', 'no-connection'); });
  const body = await res.json().catch(() => ({})) as { draft?: ProfileDraft; error?: string; retryAfter?: number; reason?: string };
  if (res.ok && body.draft) return body.draft;
  if (!body.error) throw new DraftError('unavailable', `http-${res.status}`);
  // A wait of over a minute is the daily limit; a short one is a request still in progress.
  throw new DraftError(body.error === 'rate-limited' && (body.retryAfter ?? 0) > 60 ? 'daily-limit' : body.error, body.reason);
}
