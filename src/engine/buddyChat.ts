import { getLanguage, t, type Text } from '../i18n';
import { isTicker } from './typedTrades';

export interface ChatTurn { role: 'user' | 'assistant'; content: string }

/** Which AI answers. 'gemini' (free tier) is for the owner's testing; the server refuses it for anyone else. */
export type AiChoice = 'claude' | 'gemini';

/** Bump when the notice wording changes so members are asked again. */
export const BUDDY_NOTICE_VERSION = 4;

export const BUDDY_ACK_KEY = 'pg:buddy-ack';

/** Device-only (DEVICE_KEYS). Account names, holdings per account and amounts go to the buddy unless this is switched off. */
export const BUDDY_AMOUNTS_KEY = 'pg:me:buddy-amounts';
export const loadShareAmounts = (storage: Pick<Storage, 'getItem'> = localStorage) => storage.getItem(BUDDY_AMOUNTS_KEY) !== 'false';
export const saveShareAmounts = (share: boolean, storage: Pick<Storage, 'setItem'> = localStorage) => storage.setItem(BUDDY_AMOUNTS_KEY, String(share));

const TRY_LINE = /[*`_]*\[\[\s*try\s*[:：]([^\]\n]*)\]\][*`_]*/gi;
/** What is left of that line when the answer was cut off inside it. */
const TRY_PARTIAL = /[*`_]*\[\[\s*(?:try[^\]\n]*\]?|tr|t)?…?(?=[ \t]*$)/gim;

/** An answer without its hidden "[[try: …]]" line, and the tickers that line suggests buying, five at most. */
export function splitTryLine(answer: string): { text: string; tickers: string[] } {
  const listed = [...answer.matchAll(TRY_LINE)].flatMap(m => m[1].split(/[,，、]/));
  const tickers = [...new Set(listed.map(s => s.trim().replace(/^\$/, '').toUpperCase()).filter(isTicker))];
  return { text: answer.replace(TRY_LINE, '').replace(TRY_PARTIAL, '').replace(/\n{3,}/g, '\n\n').trim(), tickers: tickers.slice(0, 5) };
}

/** Wait after each answer so a double click or Enter cannot send twice. */
export const BUDDY_COOLDOWN_MS = 2000;

/** `retryAfterS` (from a 429) turns the resting message into "try again in N minutes". */
export function buddyErrorMessage(code: unknown, retryAfterS?: number): string {
  if (code === 'rate-limited' && retryAfterS) {
    const minutes = Math.max(1, Math.ceil(retryAfterS / 60));
    return t().buddy.resting(minutes);
  }
  const errors: Record<string, string> = t().buddy.errors;
  return errors[String(code)] ?? errors['buddy-unavailable'];
}

/** Body for POST /api/chat: the de-identified context plus the conversation so far. */
export function buildChatRequest(context: string, turns: ChatTurn[], question: string, ai: AiChoice = 'claude') {
  return { language: getLanguage(), context, messages: [...turns, { role: 'user' as const, content: question.trim() }], ...(ai === 'gemini' && { ai }) };
}

export const ackValue = (version = BUDDY_NOTICE_VERSION) => String(version);

/** True when the stored acknowledgement matches the current notice version. */
export const isAcknowledged = (stored: string | null, version = BUDDY_NOTICE_VERSION) => stored === ackValue(version);

/** The conversation while the app is open; never stored. `id` changes on every clear so a late reply has nowhere to go. */
export interface Chat {
  id: number;
  turns: ChatTurn[];
  draft: string;
  includeProfile: boolean;
  ai: AiChoice;
  pending: string | null;
  error: Text | null;
  failed: string | null;
}

export const emptyChat = (id = 0): Chat => ({ id, turns: [], draft: '', includeProfile: false, ai: 'claude', pending: null, error: null, failed: null });

export const clearChat = (chat: Chat) => emptyChat(chat.id + 1);

export const askChat = (chat: Chat, question: string): Chat => ({ ...chat, draft: '', pending: question, error: null, failed: null });

/** Replaces any unsent text with an editable question; only the ticker goes into it. */
export const prefillChat = (chat: Chat, ticker: string, held = true): Chat =>
  ({ ...chat, draft: held ? t().buddy.aboutHeld(ticker) : t().buddy.aboutNew(ticker) });

export const stopChat = (chat: Chat): Chat => ({ ...chat, pending: null });

/** True when chat `id` was cleared or its question stopped, so a reply to it must be dropped. */
const isLate = (chat: Chat, id: number) => chat.id !== id || chat.pending === null;

export function answerChat(chat: Chat, id: number, answer: string): Chat {
  if (isLate(chat, id)) return chat;
  const turns: ChatTurn[] = [...chat.turns, { role: 'user', content: chat.pending! }, { role: 'assistant', content: answer }];
  return { ...chat, turns, pending: null };
}

export function failChat(chat: Chat, id: number, error: Text): Chat {
  return isLate(chat, id) ? chat : { ...chat, pending: null, error, failed: chat.pending };
}

export type BuddyAccess = 'member' | 'sign-in' | 'invite' | 'unlock' | 'off';

/** What the panel can offer for a given vault phase. */
export function buddyAccess(phaseKind: string): BuddyAccess {
  if (phaseKind === 'synced' || phaseKind === 'setup') return 'member';
  if (phaseKind === 'invite') return 'invite';
  if (phaseKind === 'off') return 'off';
  if (phaseKind === 'signed-out' || phaseKind === 'starting') return 'sign-in';
  return 'unlock';
}
