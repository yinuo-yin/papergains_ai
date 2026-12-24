// What /api/profile-draft accepts and returns. The app uses the same limits before sending.

export const ANSWER_KEYS = ['purpose', 'drop', 'avoid', 'experience'] as const;
export const DRAFT_KEYS = ['goal', 'style', 'rules', 'other'] as const;
export const MAX_ANSWER = 300;
const MAX_BOX = 600;

export type DraftAnswers = Record<(typeof ANSWER_KEYS)[number], string>;
export type ProfileDraft = Record<(typeof DRAFT_KEYS)[number], string>;

// A dollar or yuan sign, a long run of digits (an account number or an amount), or an amount written the Chinese way
// such as 5万 or 3000元. Chinese numerals need a unit, so everyday words like 千万不要 or 万一 pass.
const SENSITIVE = /[$¥]|\d{6,}|\d ?(?:万|亿|千元|元|块|美元|美金|刀)|[一二三四五六七八九十百两] ?[万亿]|[一二两三四五六七八九]千万|[一二三四五六七八九十百千万两] ?(?:元|美元|美金)|[百千万] ?[块刀]/;

/** NFKC folds full-width digits, ￥ and ＄ into the plain ones. */
export const looksSensitive = (text: string) => SENSITIVE.test(text.normalize('NFKC'));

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
