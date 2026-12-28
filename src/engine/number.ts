/** A typed amount such as "$1,200.50"; null for anything else, negatives and misplaced commas included. */
export function parseAmount(text: string): number | null {
  const plain = text.replace(/[$\s]/g, '');
  if (!/^(\d{1,3}(,\d{3})+|\d*)(\.\d*)?$/.test(plain) || !/\d/.test(plain)) return null;
  const n = Number(plain.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** parseAmount for sums that test the result: what cannot be read is NaN, never a guess. */
export const readAmount = (text: string): number => parseAmount(text) ?? NaN;
