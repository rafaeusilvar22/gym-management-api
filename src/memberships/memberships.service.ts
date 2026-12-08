import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MembershipStatus, type Role } from '../generated/prisma/enums.js';
import { scopeToTenant } from '../tenancy/tenant-scope.js';
import { ensureOwnerRemains, type MembershipChanges } from './memberships.rules.js';

@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return scopeToTenant(this.prisma, tenantId).membership.findMany({
      where: { deletedAt: null },
      orderBy: { startedAt: 'asc' },
      select: {
        id: true,
        role: true,
        status: true,
        startedAt: true,
        endedAt: true,
        user: { select: { id: true, email: true, name: true } },
      },
    });
  }

  // Vínculos de um papel (ex.: recepcionistas) e convites pendentes para esse papel.
  async listByRole(tenantId: string, role: Role) {
    const db = scopeToTenant(this.prisma, tenantId);

    const [members, pendingInvitations] = await Promise.all([
      db.membership.findMany({
        where: { role, deletedAt: null },
        orderBy: { startedAt: 'asc' },
        select: {
          id: true,
          status: true,
          startedAt: true,
          endedAt: true,
          user: { select: { id: true, email: true, name: true } },
        },
      }),
      db.invitation.findMany({
        where: { role, acceptedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { expiresAt: 'asc' },
        select: { id: true, email: true, expiresAt: true },
      }),
    ]);

    return { members, pendingInvitations };
  }

  async update(tenantId: string, actorId: string, membershipId: string, changes: MembershipChanges) {
    const db = scopeToTenant(this.prisma, tenantId);

    const current = await db.membership.findFirst({
      where: { id: membershipId, deletedAt: null },
    });

    if (!current) {
      throw new NotFoundException('Vínculo não encontrado');
    }

    const activeOwnersCount = await db.membership.count({
      where: { role: 'OWNER', status: MembershipStatus.ACTIVE, deletedAt: null },
    });

    ensureOwnerRemains(current, changes, activeOwnersCount);

    const statusData =
      changes.status === MembershipStatus.ENDED
        ? { status: MembershipStatus.ENDED, endedAt: new Date() }
        : changes.status === MembershipStatus.ACTIVE
          ? { status: MembershipStatus.ACTIVE, endedAt: null }
          : {};

    const updated = await db.membership.update({
      where: { id: membershipId },
      data: {
        ...(changes.role ? { role: changes.role } : {}),
        ...statusData,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        tenantId,
        action: 'MEMBERSHIP_UPDATED',
        payload: {
          membershipId,
          before: { role: current.role, status: current.status },
          after: { role: updated.role, status: updated.status },
        },
      },
    });

    return updated;
  }
}
