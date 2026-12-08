import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { ModalitiesService } from '../modalities/modalities.service.js';
import { PasswordResetsService } from '../password-resets/password-resets.service.js';
import { createPasswordResetLinkSchema, type CreatePasswordResetLinkInput } from '../password-resets/password-resets.schemas.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { PlatformAdminGuard } from './platform-admin.guard.js';
import { toTenantDetail, toTenantListItem } from './platform.mappers.js';
import {
  auditLogsQuerySchema,
  createTenantSchema,
  listTenantsQuerySchema,
  reissueOwnerInvitationSchema,
  updateTenantSchema,
  type CreateTenantInput,
  type ReissueOwnerInvitationInput,
  type UpdateTenantInput,
} from './platform.schemas.js';

function tenantSelect() {
  return {
    id: true,
    name: true,
    slug: true,
    type: true,
    status: true,
    city: true,
    state: true,
    cnpj: true,
    branding: true,
    createdAt: true,
    memberships: {
      where: { status: 'ACTIVE', deletedAt: null },
      select: { role: true, user: { select: { email: true } } },
    },
    invitations: {
      where: { role: 'OWNER', acceptedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 1,
      select: { email: true, expiresAt: true },
    },
  } as const;
}

@Controller('platform')
@UseGuards(PlatformAdminGuard)
export class PlatformController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invitations: InvitationsService,
    private readonly passwordResets: PasswordResetsService,
    private readonly modalities: ModalitiesService,
  ) {}

  @Get('tenants')
  async listTenants(@Query('type') type?: string) {
    const parsed = listTenantsQuerySchema.safeParse({ type });

    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Tipo inválido');
    }

    const tenants = await this.prisma.tenant.findMany({
      where: parsed.data.type ? { type: parsed.data.type } : undefined,
      orderBy: { createdAt: 'desc' },
      select: tenantSelect(),
    });

    return tenants.map(toTenantListItem);
  }

  @Get('tenants/:id')
  async getTenant(@Param('id', ParseUUIDPipe) id: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id }, select: tenantSelect() });

    if (!tenant) {
      throw new NotFoundException('Academia não encontrada');
    }

    return toTenantDetail(tenant);
  }

  @Post('tenants')
  async createTenant(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: createTenantSchema }) body: CreateTenantInput,
  ) {
    const slugTaken = await this.prisma.tenant.findUnique({ where: { slug: body.slug }, select: { id: true } });

    if (slugTaken) {
      throw new ConflictException('Já existe uma academia com este slug');
    }

    if (body.cnpj) {
      const cnpjTaken = await this.prisma.tenant.findUnique({ where: { cnpj: body.cnpj }, select: { id: true } });

      if (cnpjTaken) {
        throw new ConflictException('Já existe uma academia com este CNPJ');
      }
    }

    const tenant = await this.prisma.tenant.create({
      data: {
        name: body.name,
        slug: body.slug,
        type: body.type,
        cnpj: body.cnpj,
        state: body.state,
        city: body.city,
        branding: body.branding ?? {},
      },
    });

    await this.modalities.createDefaults(tenant.id);

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        tenantId: tenant.id,
        action: 'TENANT_CREATED',
        payload: { slug: body.slug, type: body.type, state: body.state, city: body.city },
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

  @Post('password-reset-links')
  createPasswordResetLink(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: createPasswordResetLinkSchema }) body: CreatePasswordResetLinkInput,
  ) {
    return this.passwordResets.createLink(admin.id, body.email);
  }

  @Get('tenants/:id/audit-logs')
  async listAuditLogs(@Param('id', ParseUUIDPipe) id: string, @Query('limit') limit?: string) {
    const parsed = auditLogsQuerySchema.safeParse({ limit });

    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Parâmetro inválido');
    }

    const logs = await this.prisma.auditLog.findMany({
      where: { tenantId: id },
      orderBy: { createdAt: 'desc' },
      take: parsed.data.limit,
      select: { id: true, action: true, payload: true, createdAt: true, actorId: true },
    });

    const actorIds = [...new Set(logs.map((log) => log.actorId))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, email: true } })
      : [];
    const emailById = new Map(actors.map((actor) => [actor.id, actor.email]));

    return logs.map(({ actorId, ...log }) => ({ ...log, actorEmail: emailById.get(actorId) ?? null }));
  }

  @Patch('tenants/:id')
  async updateTenant(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateTenantSchema }) body: UpdateTenantInput,
  ) {
    const current = await this.prisma.tenant.findUnique({ where: { id }, select: { id: true } });

    if (!current) {
      throw new NotFoundException('Academia não encontrada');
    }

    if (body.cnpj) {
      const cnpjTaken = await this.prisma.tenant.findFirst({
        where: { cnpj: body.cnpj, NOT: { id } },
        select: { id: true },
      });

      if (cnpjTaken) {
        throw new ConflictException('Já existe uma academia com este CNPJ');
      }
    }

    const tenant = await this.prisma.tenant.update({
      where: { id },
      data: body,
      select: tenantSelect(),
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        tenantId: id,
        action: 'TENANT_UPDATED',
        payload: { changes: Object.keys(body) },
      },
    });

    return toTenantDetail(tenant);
  }

  @Post('tenants/:id/owner-invitation')
  async reissueOwnerInvitation(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: reissueOwnerInvitationSchema }) body: ReissueOwnerInvitationInput,
  ) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id }, select: { id: true } });

    if (!tenant) {
      throw new NotFoundException('Academia não encontrada');
    }

    // Invalida convites de dono ainda válidos, para que só o link mais novo funcione.
    await this.prisma.invitation.updateMany({
      where: { tenantId: id, role: Role.OWNER, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    });

    const invitation = await this.invitations.create({
      tenantId: id,
      email: body.email,
      role: Role.OWNER,
      createdById: admin.id,
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        tenantId: id,
        action: 'OWNER_INVITATION_REISSUED',
        payload: { email: body.email },
      },
    });

    return invitation;
  }
}
