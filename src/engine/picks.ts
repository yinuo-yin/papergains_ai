// Adding and removing the profile's ready-made sentences without touching what the member typed.

const whole = (sentence: string) => new RegExp(`(^|\\s)${sentence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`);

export const isPicked = (text: string, sentence: string) => whole(sentence).test(text);

/** Removes the sentence if it is there; else swaps it for one of `rivals`, else adds it at the end. */
export function togglePick(text: string, sentence: string, rivals: string[] = []): string {
  if (isPicked(text, sentence)) return text.replace(whole(sentence), '').trim();
  const rival = rivals.find(r => isPicked(text, r));
  if (rival) return text.replace(whole(rival), (_, gap: string) => gap + sentence);
  return text.trim() ? `${text.trimEnd()} ${sentence}` : sentence;
}
