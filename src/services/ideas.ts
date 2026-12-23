import { authHeaders } from './marketData';
import { hasIdeasConsent, loadIdeas, saveIdeas } from '../storage/ideasStorage';
import type { Idea, IdeaRequest } from '../../api/_ideas';
import { getLanguage, t } from '../i18n';

function message(code = 'unavailable', reason?: string): string {
  const messages: Record<string, string> = t().ideas.errors;
  const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? t().common.code(reason) : '';
  return (messages[code] ?? messages.unavailable) + detail;
}

async function request(body: IdeaRequest): Promise<{ ideas: Idea[] } | { error: string }> {
  try {
    const res = await fetch('/api/ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ ...body, language: getLanguage() }),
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
