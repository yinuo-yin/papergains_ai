import { describe, it, expect } from 'vitest';
import { classifySignInError, signInErrorMessage } from './cloudVault';

describe('classifySignInError', () => {
  it('falls back to a redirect when the popup is blocked or unsupported', () => {
    expect(classifySignInError('auth/popup-blocked')).toBe('redirect');
    expect(classifySignInError('auth/operation-not-supported-in-this-environment')).toBe('redirect');
  });
  it('treats closing the popup as a cancel, not an error', () => {
    expect(classifySignInError('auth/popup-closed-by-user')).toBe('cancelled');
    expect(classifySignInError('auth/cancelled-popup-request')).toBe('cancelled');
  });
  it('reports everything else', () => {
    expect(classifySignInError('auth/unauthorized-domain')).toBe('failed');
    expect(classifySignInError(undefined)).toBe('failed');
  });
});

describe('signInErrorMessage', () => {
  it('explains an unauthorized domain', () => {
    expect(signInErrorMessage({ code: 'auth/unauthorized-domain' })()).toBe("This address isn't allowed in Firebase yet.");
  });
  it('passes other messages through', () => {
    expect(signInErrorMessage(new Error('boom'))()).toBe('boom');
  });
});
