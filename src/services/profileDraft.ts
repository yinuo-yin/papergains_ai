import { authHeaders } from './marketData';
import { ANSWER_KEYS, looksSensitive, type DraftAnswers, type ProfileDraft } from '../../api/_profileDraft';
import { getLanguage, t, TextError } from '../i18n';

/** Device-only (DEVICE_KEYS). */
export const DRAFT_ACK_KEY = 'pg:profile-draft-ack';

export const hasDraftConsent = () => localStorage.getItem(DRAFT_ACK_KEY) === '1';
export const giveDraftConsent = () => localStorage.setItem(DRAFT_ACK_KEY, '1');

export class DraftError extends TextError {
  constructor(code: string, reason?: string) {
    super(() => {
      const messages: Record<string, string> = t().helper.errors;
      const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? t().common.code(reason) : '';
      return (messages[code] ?? messages.unavailable) + detail;
    });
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
    body: JSON.stringify({ ...Object.fromEntries(ANSWER_KEYS.map(k => [k, answers[k]])), language: getLanguage() }),
  }).catch(() => { throw new DraftError('unavailable', 'no-connection'); });
  const body = await res.json().catch(() => ({})) as { draft?: ProfileDraft; error?: string; retryAfter?: number; reason?: string };
  if (res.ok && body.draft) return body.draft;
  if (!body.error) throw new DraftError('unavailable', `http-${res.status}`);
  // A wait of over a minute is the daily limit; a short one is a request still in progress.
  throw new DraftError(body.error === 'rate-limited' && (body.retryAfter ?? 0) > 60 ? 'daily-limit' : body.error, body.reason);
}
