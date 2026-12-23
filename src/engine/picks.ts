// Adding and removing the profile's ready-made sentences without touching what the member typed.

// A Chinese sentence ends at its "。", with or without a space around it.
const whole = (sentence: string) => new RegExp(
  `(^|\\s|(?<=。))${sentence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${sentence.endsWith('。') ? '' : '(?=\\s|$)'}`,
);

/** `sentence` may be one choice written in several languages, the one to add first. */
export function isPicked(text: string, sentence: string | string[]): boolean {
  return [sentence].flat().some(s => whole(s).test(text));
}

/** Removes the sentence if it is there; else swaps it for one of `rivals`, else adds it at the end. */
export function togglePick(text: string, sentence: string | string[], rivals: string[] = []): string {
  const forms = [sentence].flat();
  if (isPicked(text, forms)) return forms.reduce((left, s) => left.replace(whole(s), ''), text).trim();
  const rival = rivals.find(r => isPicked(text, r));
  if (rival) return text.replace(whole(rival), (_, gap: string) => gap + forms[0]);
  const typed = text.trimEnd();
  if (!typed) return forms[0];
  return `${typed}${typed.endsWith('。') ? '' : ' '}${forms[0]}`;
}
