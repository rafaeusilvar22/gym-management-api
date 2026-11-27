import { describe, expect, it } from 'vitest';
import { INVITATION_TTL_DAYS, invitationExpiry, isInvitationUsable } from './invitations.rules.js';

const now = new Date('2026-12-01T12:00:00Z');

describe('invitation rules', () => {
  it('define validade de 7 dias a partir de agora', () => {
    const expiry = invitationExpiry(now);

    expect(expiry.getTime() - now.getTime()).toBe(INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
  });

  it('aceita convite pendente dentro da validade', () => {
    expect(isInvitationUsable({ acceptedAt: null, expiresAt: new Date('2026-12-02T00:00:00Z') }, now)).toBe(true);
  });

  it('recusa convite já aceito', () => {
    expect(isInvitationUsable({ acceptedAt: now, expiresAt: new Date('2026-12-02T00:00:00Z') }, now)).toBe(false);
  });

  it('recusa convite expirado', () => {
    expect(isInvitationUsable({ acceptedAt: null, expiresAt: new Date('2026-11-30T00:00:00Z') }, now)).toBe(false);
  });
});
