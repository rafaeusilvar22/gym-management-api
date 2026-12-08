import { describe, expect, it } from 'vitest';
import { PASSWORD_RESET_TTL_MINUTES, isPasswordResetUsable, passwordResetExpiry } from './password-resets.rules.js';

const now = new Date('2026-12-01T12:00:00Z');

describe('password reset rules', () => {
  it('define validade de 1 hora a partir de agora', () => {
    const expiry = passwordResetExpiry(now);

    expect(expiry.getTime() - now.getTime()).toBe(PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
  });

  it('aceita token não usado e dentro da validade', () => {
    expect(isPasswordResetUsable({ usedAt: null, expiresAt: new Date(now.getTime() + 1000) }, now)).toBe(true);
  });

  it('recusa token já usado', () => {
    expect(isPasswordResetUsable({ usedAt: now, expiresAt: new Date(now.getTime() + 1000) }, now)).toBe(false);
  });

  it('recusa token expirado', () => {
    expect(isPasswordResetUsable({ usedAt: null, expiresAt: now }, now)).toBe(false);
  });
});
