import { useCallback, useRef, useState } from 'react';
import { authHeaders } from '../services/marketData';
import { buildChatRequest, buddyErrorMessage, type ChatTurn } from '../engine/buddyChat';

/** One in-memory conversation with the buddy. Nothing is saved; one request at a time. */
export function useBuddy(context: string) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const ask = useCallback(async (question: string) => {
    const q = question.trim();
    if (!q || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setPending(q);
    setError(null);
    setFailed(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify(buildChatRequest(context, turns, q)),
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({})) as { answer?: string; error?: string };
      if (!res.ok || typeof body.answer !== 'string') throw new Error(body.error);
      const answer = body.answer;
      setTurns(t => [...t, { role: 'user', content: q }, { role: 'assistant', content: answer }]);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(buddyErrorMessage((e as Error).message));
      setFailed(q);
    } finally {
      abort.current = null;
      setPending(null);
    }
  }, [context, turns]);

  const stop = useCallback(() => abort.current?.abort(), []);

  return { turns, pending, error, failed, ask, stop };
}
