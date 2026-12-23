import { describe, it, expect } from 'vitest';
import { CODE_ALPHABET, CODE_LENGTH, formatCode, generateCode, hashCode, normalizeCode, seatSummary, inviteMessage } from './inviteCode';

describe('invite codes', () => {
  it('has 12 characters, shown as ABCD-EFGH-JKLM', () => {
    expect(CODE_LENGTH).toBe(12);
    expect(formatCode(generateCode())).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){2}$/);
  });

  it('generates codes of the right length from the unambiguous alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateCode();
      expect(code).toHaveLength(CODE_LENGTH);
      expect([...code].every(c => CODE_ALPHABET.includes(c))).toBe(true);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(generateCode()).not.toBe(generateCode());
  });

  it('normalizes case, dashes and spaces', () => {
    expect(normalizeCode(' abcd-efgh jklm ')).toBe('ABCDEFGHJKLM');
  });

  it('formats as groups of four', () => {
    expect(formatCode('ABCDEFGHJKLM')).toBe('ABCD-EFGH-JKLM');
  });

  it('hashes to 64 hex chars, the same for every spelling of a code', async () => {
    const hash = await hashCode('ABCD-EFGH-JKLM');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashCode('abcdefghjklm')).toBe(hash);
    expect(await hashCode('ABCD-EFGH-JKMN')).not.toBe(hash);
  });

  it('known SHA-256 of "ABC"', async () => {
    expect(await hashCode('a-b c')).toBe('b5d4045c3f466fa91fe2cc6abe79232a1a57cdf104f7a26e716e0a1e2789df78');
  });
});

describe('seatSummary', () => {
  it('counts the owner, members and open invitations out of 5', () => {
    expect(seatSummary(1, 1)).toEqual({ used: 3, total: 5, full: false });
    expect(seatSummary(2, 2)).toEqual({ used: 5, total: 5, full: true });
    expect(seatSummary(0, 0).used).toBe(1);
  });
});

describe('inviteMessage', () => {
  it('gives the address, the code and how to open it', () => {
    const text = inviteMessage('https://example.test', 'AAAA-BBBB-CCCC');
    for (const part of ['https://example.test', 'AAAA-BBBB-CCCC', 'Safari or Chrome']) expect(text).toContain(part);
    expect(text).not.toContain('computer');
  });
});
