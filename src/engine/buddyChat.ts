export interface ChatTurn { role: 'user' | 'assistant'; content: string }

/** Which AI answers. 'gemini' (free tier) is for the owner's testing; the server refuses it for anyone else. */
export type AiChoice = 'claude' | 'gemini';

/** Bump when the notice wording changes so members are asked again. */
export const BUDDY_NOTICE_VERSION = 2;

export const BUDDY_ACK_KEY = 'pg:buddy-ack';

export const GEMINI_TEST_NOTE = 'Test mode: free Gemini. Google may keep these chats, use them to improve its products, and people may read them. New chat switches back to Claude.';

export const BUDDY_NOTE = 'Chats go to Anthropic\'s Claude, which doesn\'t train on them. Only percentages and tickers are sent. Please don\'t type names, account numbers or dollar amounts. Not financial advice.';

export const BUDDY_QUESTIONS = [
  { label: 'Concentration risks', q: 'Where am I most concentrated, and what is one rebalancing idea?' },
  { label: 'What should I add?', q: 'What type of position would best diversify my portfolio?' },
  { label: 'Full checkup', q: 'Give me a portfolio checkup: concentration, gaps, and anything that stands out for my goals.' },
  { label: 'Tech selloff', q: 'If tech sold off broadly, which of my positions are most exposed?' },
  { label: 'What to exit?', q: 'Given my Exit Watch list and concentration, which position looks most worth selling?' },
];

const ERROR_TEXT: Record<string, string> = {
  'sign-in-required': 'Please sign in again to chat with the buddy.',
  'members-only': 'The buddy is for invited members. Ask the owner for an invitation.',
  'rate-limited': 'The buddy is resting. Please try again in a few minutes.',
  'buddy-unavailable': 'The buddy is unavailable right now. Please try again later.',
  'budget-used': "The buddy has used this month's budget. It's back once the owner adds credit.",
  'owner-only': 'Only the site owner can use the free test AI.',
  'too-long': 'That question is too long. Please shorten it.',
  'bad-request': 'Something went wrong with that question. Please try again.',
};

/** Wait after each answer so a double click or Enter cannot send twice. */
export const BUDDY_COOLDOWN_MS = 2000;

/** `retryAfterS` (from a 429) turns the resting message into "try again in N minutes". */
export function buddyErrorMessage(code: unknown, retryAfterS?: number): string {
  if (code === 'rate-limited' && retryAfterS) {
    const minutes = Math.max(1, Math.ceil(retryAfterS / 60));
    return `The buddy is resting. Please try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  }
  return ERROR_TEXT[String(code)] ?? ERROR_TEXT['buddy-unavailable'];
}

/** Body for POST /api/chat: the de-identified context plus the conversation so far. */
export function buildChatRequest(context: string, turns: ChatTurn[], question: string, ai: AiChoice = 'claude') {
  return { context, messages: [...turns, { role: 'user' as const, content: question.trim() }], ...(ai === 'gemini' && { ai }) };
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
  error: string | null;
  failed: string | null;
}

export const emptyChat = (id = 0): Chat => ({ id, turns: [], draft: '', includeProfile: false, ai: 'claude', pending: null, error: null, failed: null });

export const clearChat = (chat: Chat) => emptyChat(chat.id + 1);

export const askChat = (chat: Chat, question: string): Chat => ({ ...chat, draft: '', pending: question, error: null, failed: null });

/** Replaces any unsent text with an editable question; only the ticker goes into it. */
export const prefillChat = (chat: Chat, ticker: string, held = true): Chat =>
  ({ ...chat, draft: held ? `What should I know about ${ticker} in my portfolio?` : `What should I know about ${ticker} before adding it to my portfolio?` });

export const stopChat = (chat: Chat): Chat => ({ ...chat, pending: null });

/** True when chat `id` was cleared or its question stopped, so a reply to it must be dropped. */
const isLate = (chat: Chat, id: number) => chat.id !== id || chat.pending === null;

export function answerChat(chat: Chat, id: number, answer: string): Chat {
  if (isLate(chat, id)) return chat;
  const turns: ChatTurn[] = [...chat.turns, { role: 'user', content: chat.pending! }, { role: 'assistant', content: answer }];
  return { ...chat, turns, pending: null };
}

export function failChat(chat: Chat, id: number, error: string): Chat {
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
