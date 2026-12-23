/** Invitation codes: made in the owner's browser; only the SHA-256 of the normalized code is stored. */

/** No 0/O or 1/I/L, so a code read aloud or from a screenshot is hard to mistype. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 12;
/** Seats include the owner, so the owner can hand out MAX_SEATS - 1 invitations. */
export const MAX_SEATS = 5;

/** Uppercase, letters and digits only: "abcd-efgh jk" -> "ABCDEFGHJK". */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** "ABCDEFGHJKLM" -> "ABCD-EFGH-JKLM". */
export function formatCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? '';
}

export function generateCode(): string {
  // Reject bytes past the last whole multiple of the alphabet so every letter is equally likely.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = '';
  while (code.length < CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      if (b < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return code;
}

/** Hex SHA-256 of the normalized code: the document id under `invites/`. */
export async function hashCode(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizeCode(input));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export interface SeatSummary { used: number; total: number; full: boolean }

/** Seats taken by the owner, the members and the unused invitations. */
export function seatSummary(memberCount: number, openInviteCount: number): SeatSummary {
  const used = 1 + memberCount + openInviteCount;
  return { used, total: MAX_SEATS, full: used >= MAX_SEATS };
}

/** What the owner sends along with a new code. */
export const inviteMessage = (site: string, code: string) =>
  `You're invited to Paper Gains: ${site}\nYour invitation code: ${code}\nOpen it in Safari or Chrome. It works best on a computer for now.`;
