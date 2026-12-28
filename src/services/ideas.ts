import { authHeaders } from './marketData';
import { hasIdeasConsent, loadIdeaAsks, loadIdeas, renameIdeas, saveIdeaAsks, saveIdeas, type IdeaError } from '../storage/ideasStorage';
import { recordIdeas } from '../storage/ideaRecordStorage';
import { spentAsks } from '../engine/ideas';
import type { Idea, IdeaRequest } from '../../api/_ideas';
import { getLanguage, t } from '../i18n';

export function ideaErrorText(error: IdeaError | string): string {
  if (typeof error === 'string') return error;
  const { code, reason } = error;
  const messages: Record<string, string> = t().ideas.errors;
  const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? t().common.code(reason) : '';
  return (messages[code] ?? messages.unavailable) + detail;
}

type Result = ({ ideas: Idea[] } | { error: IdeaError }) & { asks?: (before: number[]) => number[] };

/** Replies that used one of the day's sets. */
const COUNTED = new Set([200, 422, 503]);

async function request(body: IdeaRequest): Promise<Result> {
  try {
    const res = await fetch('/api/ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ ...body, language: getLanguage() }),
    });
    const reply = await res.json().catch(() => ({})) as { ideas?: Idea[]; error?: string; retryAfter?: number; reason?: string };
    const asks = COUNTED.has(res.status) ? (before: number[]) => [...before.slice(-9), Date.now()] : undefined;
    if (res.ok && reply.ideas) return { ideas: reply.ideas, asks };
    // A wait of over a minute is the daily limit; a short one is a request still in progress.
    const code = reply.error === 'rate-limited' && (reply.retryAfter ?? 0) > 60 ? 'daily-limit' : reply.error;
    return {
      error: { code: code ?? 'unavailable', reason: reply.reason ?? (reply.error ? undefined : `http-${res.status}`) },
      asks: code === 'daily-limit' ? () => spentAsks(reply.retryAfter!, Date.now()) : asks,
    };
  } catch {
    return { error: { code: 'unavailable', reason: 'no-connection' } };
  }
}

let pending: { scope: string; done: Promise<void> } | null = null;

/** The request on its way, if any: it outlives the view that started it. */
export const pendingIdeas = () => pending;

/** Moves ideas to an account's new name, including a set still on its way. */
export function renameIdeaScope(from: string, to: string) {
  renameIdeas(from, to);
  if (pending?.scope === from) pending.scope = to;
}

/** Asks once and saves what comes back under `scope`. `tried` is written first, so a reload does not ask again. */
export function fetchIdeas(body: IdeaRequest, scope: string, day: string, key: string): Promise<void> {
  if (pending || !hasIdeasConsent()) return pending?.done ?? Promise.resolve();
  saveIdeas(scope, { ...loadIdeas(scope), tried: { day, key } });
  const asked = { scope, done: Promise.resolve() };
  asked.done = request(body).then(result => {
    pending = null;
    const saved = loadIdeas(asked.scope);
    // Data cleared while waiting: keep nothing.
    if (saved.tried?.key !== key) return;
    if (result.asks) saveIdeaAsks(result.asks(loadIdeaAsks()));
    saveIdeas(asked.scope, 'ideas' in result
      ? { ...saved, set: { at: Date.now(), sector: body.sector, ideas: result.ideas } }
      : { ...saved, tried: { day, key, error: result.error } });
    if ('ideas' in result) recordIdeas(result.ideas, Date.now());
  });
  pending = asked;
  return asked.done;
}
