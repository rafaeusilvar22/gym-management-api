import { Body, ConflictException, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { PlatformAdminGuard } from './platform-admin.guard.js';
import { createTenantSchema, type CreateTenantInput } from './platform.schemas.js';

@Controller('platform')
@UseGuards(PlatformAdminGuard)
export class PlatformController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invitations: InvitationsService,
  ) {}

  @Post('tenants')
  async createTenant(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: createTenantSchema }) body: CreateTenantInput,
  ) {
    const slugTaken = await this.prisma.tenant.findUnique({ where: { slug: body.slug }, select: { id: true } });

    if (slugTaken) {
      throw new ConflictException('Já existe uma academia com este slug');
    }

    const tenant = await this.prisma.tenant.create({
      data: { name: body.name, slug: body.slug, type: body.type },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        tenantId: tenant.id,
        action: 'TENANT_CREATED',
        payload: { slug: body.slug, type: body.type },
      },
    });

    const ownerInvitation = await this.invitations.create({
      tenantId: tenant.id,
      email: body.ownerEmail,
      role: Role.OWNER,
      createdById: admin.id,
    });

    return { tenant, ownerInvitation };
  }
}
