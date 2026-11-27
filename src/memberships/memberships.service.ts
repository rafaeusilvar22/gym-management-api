import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MembershipStatus } from '../generated/prisma/enums.js';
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
