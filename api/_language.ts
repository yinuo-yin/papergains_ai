/** The language the AI is asked to answer in. Only these codes are accepted; anything else is English. */
export type Language = 'en' | 'zh';
export const toLanguage = (value: unknown): Language => (value === 'zh' ? 'zh' : 'en');
/** Added to the system text. English adds nothing, so those requests are as before. */
export const answerIn = (language: Language) => (language === 'zh' ? 'Answer in Simplified Chinese.' : '');
