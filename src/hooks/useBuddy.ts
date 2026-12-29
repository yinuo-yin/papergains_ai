import { useCallback, useEffect, useRef, useState } from 'react';
import { authHeaders } from '../services/marketData';
import { t } from '../i18n';
import {
  BUDDY_COOLDOWN_MS, buildChatRequest, buddyErrorMessage,
  emptyChat, clearChat, askChat, prefillChat, stopChat, answerChat, failChat, loadShareAmounts, saveShareAmounts, type AiChoice,
} from '../engine/buddyChat';

class RequestError extends Error {
  code?: string;
  retryAfterS?: number;
  reason?: string;
  constructor(code?: string, retryAfterS?: number, reason?: string) {
    super(code); this.code = code; this.retryAfterS = retryAfterS; this.reason = reason;
  }
}

/**
 * The one in-memory conversation with the buddy. Nothing is saved; one request at a time, then a short cooldown (longer after a rate limit).
 * A new `session` (lock, sign-out, Forget) empties it and drops any reply on its way.
 */
export function useBuddy(session: number) {
  const [chat, setChat] = useState(() => emptyChat());
  const [seenSession, setSeenSession] = useState(session);
  const [cooling, setCooling] = useState(false);
  const [shareAmounts, setShare] = useState(() => loadShareAmounts());
  const abort = useRef<AbortController | null>(null);
  const coolTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  if (seenSession !== session) {
    setSeenSession(session);
    setChat(clearChat);
    setCooling(false);
  }

  const cancel = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    clearTimeout(coolTimer.current);
  }, []);

  useEffect(() => cancel, [session, cancel]);

  const cooldown = (ms: number) => {
    clearTimeout(coolTimer.current);
    setCooling(true);
    coolTimer.current = setTimeout(() => setCooling(false), ms);
  };

  const ask = async (question: string, context: string) => {
    const q = question.trim();
    if (!q || abort.current || cooling) return;
    const controller = new AbortController();
    const { id, turns, ai } = chat;
    abort.current = controller;
    setChat(c => askChat(c, q));
    let waitMs = BUDDY_COOLDOWN_MS;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify(buildChatRequest(context, turns, q, ai)),
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({})) as { answer?: string; error?: string; retryAfter?: number; reason?: string };
      if (!res.ok || typeof body.answer !== 'string') throw new RequestError(body.error, body.retryAfter, body.reason);
      const answer = body.answer;
      setChat(c => answerChat(c, id, answer));
    } catch (e) {
      if (controller.signal.aborted) return;
      const { code, retryAfterS, reason } = e instanceof RequestError ? e : { code: undefined, retryAfterS: undefined, reason: undefined };
      if (retryAfterS) waitMs = retryAfterS * 1000;
      const detail = () => (reason && /^[a-z0-9-]{1,30}$/.test(reason) ? t().common.code(reason) : '');
      setChat(c => failChat(c, id, () => buddyErrorMessage(code, retryAfterS) + detail()));
    } finally {
      // A cleared chat has already let go of this request.
      if (abort.current === controller) {
        abort.current = null;
        cooldown(waitMs);
      }
    }
  };

  const stop = () => {
    abort.current?.abort();
    setChat(stopChat);
  };

  const newChat = () => {
    cancel();
    setCooling(false);
    setChat(clearChat);
  };

  const setDraft = (draft: string) => setChat(c => ({ ...c, draft }));
  const prefill = (ticker: string, held?: boolean) => setChat(c => prefillChat(c, ticker, held));
  const setIncludeProfile = (includeProfile: boolean) => setChat(c => ({ ...c, includeProfile }));
  // Earlier answers may quote amounts and account names, and are sent with each question.
  const dropTurns = () => {
    cancel();
    setCooling(false);
    setChat(c => ({ ...clearChat(c), draft: c.draft, includeProfile: c.includeProfile, ai: c.ai }));
  };

  // The free test AI never gets what is shared with Claude.
  const setAi = (ai: AiChoice) => {
    if (ai === 'gemini' && shareAmounts) dropTurns();
    setChat(c => ({ ...c, ai }));
  };

  const setShareAmounts = (share: boolean) => {
    saveShareAmounts(share);
    setShare(share);
    if (!share) dropTurns();
  };

  return { chat, cooling, shareAmounts, ask, stop, newChat, setDraft, prefill, setIncludeProfile, setShareAmounts, setAi };
}

export type Buddy = ReturnType<typeof useBuddy>;
