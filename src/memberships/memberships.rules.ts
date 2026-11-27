import { ConflictException } from '@nestjs/common';
import type { MembershipStatus, Role } from '../generated/prisma/enums.js';

export interface MembershipState {
  role: Role;
  status: MembershipStatus;
}

export interface MembershipChanges {
  role?: Role;
  status?: MembershipStatus;
}

// Impede que a última pessoa com papel de dono perca esse papel ou o vínculo.
export function ensureOwnerRemains(
  current: MembershipState,
  changes: MembershipChanges,
  activeOwnersCount: number,
): void {
  const isActiveOwner = current.role === 'OWNER' && current.status === 'ACTIVE';

  if (!isActiveOwner) {
    return;
  }

  const nextRole = changes.role ?? current.role;
  const nextStatus = changes.status ?? current.status;
  const remainsOwner = nextRole === 'OWNER' && nextStatus === 'ACTIVE';

  if (!remainsOwner && activeOwnersCount <= 1) {
    throw new ConflictException('A academia precisa ter pelo menos um dono ativo');
  }
}
