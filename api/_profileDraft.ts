// What /api/profile-draft accepts and returns. The app uses the same limits before sending.

export const ANSWER_KEYS = ['purpose', 'drop', 'avoid', 'experience'] as const;
export const DRAFT_KEYS = ['goal', 'style', 'rules', 'other'] as const;
export const MAX_ANSWER = 300;
const MAX_BOX = 600;

export type DraftAnswers = Record<(typeof ANSWER_KEYS)[number], string>;
export type ProfileDraft = Record<(typeof DRAFT_KEYS)[number], string>;

/** A dollar sign or a long run of digits (an account number or an amount) is not sent on. */
export const looksSensitive = (text: string) => /\$|\d{6,}/.test(text);

/** Rebuilds the request answer by answer, so nothing else can reach the model. */
export function parseDraftRequest(body: unknown): DraftAnswers | 'bad-request' | 'too-long' {
  const given = (body ?? {}) as Partial<Record<string, unknown>>;
  const answers = {} as DraftAnswers;
  for (const key of ANSWER_KEYS) {
    const value = given[key] ?? '';
    if (typeof value !== 'string' || looksSensitive(value)) return 'bad-request';
    if (value.length > MAX_ANSWER) return 'too-long';
    answers[key] = value.trim();
  }
  return ANSWER_KEYS.some(k => answers[k]) ? answers : 'bad-request';
}

/** The model's four boxes, or null when the reply has nothing usable. */
export function checkDraft(raw: unknown): ProfileDraft | null {
  const given = (raw ?? {}) as Partial<Record<string, unknown>>;
  const draft = Object.fromEntries(DRAFT_KEYS.map(k => [k, typeof given[k] === 'string' ? (given[k] as string).trim().slice(0, MAX_BOX) : ''])) as ProfileDraft;
  return DRAFT_KEYS.some(k => draft[k]) ? draft : null;
}
