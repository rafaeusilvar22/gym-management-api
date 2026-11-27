export const INVITATION_TTL_DAYS = 7;

export function invitationExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function isInvitationUsable(
  invitation: { acceptedAt: Date | null; expiresAt: Date },
  now: Date = new Date(),
): boolean {
  return invitation.acceptedAt === null && invitation.expiresAt.getTime() > now.getTime();
}
