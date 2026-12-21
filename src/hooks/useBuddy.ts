import { useCallback, useEffect, useRef, useState } from 'react';
import { authHeaders } from '../services/marketData';
import { BUDDY_COOLDOWN_MS, buildChatRequest, buddyErrorMessage, type ChatTurn } from '../engine/buddyChat';

class RequestError extends Error {
  code?: string;
  retryAfterS?: number;
  reason?: string;
  constructor(code?: string, retryAfterS?: number, reason?: string) {
    super(code); this.code = code; this.retryAfterS = retryAfterS; this.reason = reason;
  }
}

/** One in-memory conversation with the buddy. Nothing is saved; one request at a time, then a short cooldown (longer after a rate limit). */
export function useBuddy(context: string) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [cooling, setCooling] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const coolTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(coolTimer.current), []);

  const cooldown = (ms: number) => {
    clearTimeout(coolTimer.current);
    setCooling(true);
    coolTimer.current = setTimeout(() => setCooling(false), ms);
  };

  const ask = useCallback(async (question: string) => {
    const q = question.trim();
    if (!q || abort.current || cooling) return;
    const controller = new AbortController();
    abort.current = controller;
    setPending(q);
    setError(null);
    setFailed(null);
    let waitMs = BUDDY_COOLDOWN_MS;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify(buildChatRequest(context, turns, q)),
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({})) as { answer?: string; error?: string; retryAfter?: number; reason?: string };
      if (!res.ok || typeof body.answer !== 'string') throw new RequestError(body.error, body.retryAfter, body.reason);
      const answer = body.answer;
      setTurns(t => [...t, { role: 'user', content: q }, { role: 'assistant', content: answer }]);
    } catch (e) {
      if (controller.signal.aborted) return;
      const { code, retryAfterS, reason } = e instanceof RequestError ? e : { code: undefined, retryAfterS: undefined, reason: undefined };
      if (retryAfterS) waitMs = retryAfterS * 1000;
      const detail = reason && /^[a-z0-9-]{1,30}$/.test(reason) ? ` (code: ${reason})` : '';
      setError(buddyErrorMessage(code, retryAfterS) + detail);
      setFailed(q);
    } finally {
      abort.current = null;
      setPending(null);
      cooldown(waitMs);
    }
  }, [context, turns, cooling]);

  const stop = useCallback(() => abort.current?.abort(), []);

  return { turns, pending, error, failed, cooling, ask, stop };
}
