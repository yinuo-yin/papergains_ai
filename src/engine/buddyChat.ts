export interface ChatTurn { role: 'user' | 'assistant'; content: string }

/** Bump when the notice wording changes so members are asked again. */
export const BUDDY_NOTICE_VERSION = 1;

export const BUDDY_ACK_KEY = 'pg:buddy-ack';

export const BUDDY_NOTE = 'Chats go to Google\'s free Gemini service and may be kept and read. Only percentages and tickers are sent. Please don\'t type names, account numbers or dollar amounts. Not financial advice.';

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
export function buildChatRequest(context: string, turns: ChatTurn[], question: string) {
  return { context, messages: [...turns, { role: 'user' as const, content: question.trim() }] };
}

export const ackValue = (version = BUDDY_NOTICE_VERSION) => String(version);

/** True when the stored acknowledgement matches the current notice version. */
export const isAcknowledged = (stored: string | null, version = BUDDY_NOTICE_VERSION) => stored === ackValue(version);

export type BuddyAccess = 'member' | 'sign-in' | 'invite' | 'unlock' | 'off';

/** What the panel can offer for a given vault phase. */
export function buddyAccess(phaseKind: string): BuddyAccess {
  if (phaseKind === 'synced' || phaseKind === 'setup') return 'member';
  if (phaseKind === 'invite') return 'invite';
  if (phaseKind === 'off') return 'off';
  if (phaseKind === 'signed-out' || phaseKind === 'starting') return 'sign-in';
  return 'unlock';
}
