/** A typed amount such as "$1,200.50"; null for anything else, negatives included. */
export function parseAmount(text: string): number | null {
  const plain = text.replace(/[$,\s]/g, '');
  const n = Number(plain);
  return /^\d*\.?\d*$/.test(plain) && /\d/.test(plain) && Number.isFinite(n) ? n : null;
}
