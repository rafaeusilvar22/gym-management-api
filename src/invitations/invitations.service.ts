import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PasswordService } from '../auth/password.service.js';
import { hashToken } from '../auth/tokens.service.js';
import { normalizeEmail } from '../common/email.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MembershipStatus, type Role } from '../generated/prisma/enums.js';
import { scopeToTenant } from '../tenancy/tenant-scope.js';
import { invitationExpiry, isInvitationUsable } from './invitations.rules.js';

export interface CreateInvitationInput {
  tenantId: string;
  email: string;
  role: Role;
  createdById: string;
}

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async create(input: CreateInvitationInput) {
    const email = normalizeEmail(input.email);
    const db = scopeToTenant(this.prisma, input.tenantId);

    const activeMembership = await db.membership.findFirst({
      where: { status: MembershipStatus.ACTIVE, deletedAt: null, user: { email } },
      select: { id: true },
    });

    if (activeMembership) {
      throw new ConflictException('Essa pessoa já tem vínculo ativo com a academia');
    }

    const pending = await db.invitation.findFirst({
      where: { email, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });

    if (pending) {
      throw new ConflictException('Já existe um convite pendente para este e-mail');
    }

    const token = randomBytes(32).toString('base64url');
    const invitation = await db.invitation.create({
      data: {
        tenantId: input.tenantId,
        email,
        role: input.role,
        tokenHash: hashToken(token),
        expiresAt: invitationExpiry(),
        createdById: input.createdById,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: input.createdById,
        tenantId: input.tenantId,
        action: 'INVITATION_CREATED',
        payload: { invitationId: invitation.id, role: input.role },
      },
    });

    // Sem serviço de e-mail ainda, o token é devolvido ao administrador para
    // compartilhar o link manualmente. Remover este retorno antes de produção.
    return {
      id: invitation.id,
      email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      token,
    };
  }

  async accept(token: string, password: string, name?: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (!invitation || !isInvitationUsable(invitation)) {
      throw new NotFoundException('Convite inválido ou expirado');
    }

    let user = await this.prisma.user.findUnique({ where: { email: invitation.email } });

    if (user) {
      const valid = await this.passwords.verify(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Senha incorreta para a conta existente com este e-mail');
      }
    } else {
      user = await this.prisma.user.create({
        data: {
          email: invitation.email,
          passwordHash: await this.passwords.hash(password),
          name: name ?? null,
        },
      });
    }

    const userId = user.id;

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.membership.findUnique({
        where: { userId_tenantId: { userId, tenantId: invitation.tenantId } },
      });

      if (existing && existing.status === MembershipStatus.ACTIVE && !existing.deletedAt) {
        throw new ConflictException('Você já faz parte desta academia');
      }

      // Reativa o vínculo anterior, se existir, para manter o histórico associado a ele.
      if (existing) {
        await tx.membership.update({
          where: { id: existing.id },
          data: {
            role: invitation.role,
            status: MembershipStatus.ACTIVE,
            endedAt: null,
            deletedAt: null,
          },
        });
      } else {
        await tx.membership.create({
          data: { userId, tenantId: invitation.tenantId, role: invitation.role },
        });
      }

      await tx.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          tenantId: invitation.tenantId,
          action: 'INVITATION_ACCEPTED',
          payload: { invitationId: invitation.id, role: invitation.role },
        },
      });
    });

    return { tenantId: invitation.tenantId, role: invitation.role };
  }

  async getPublicInfo(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { tenant: { select: { name: true } } },
    });

    if (!invitation || !isInvitationUsable(invitation)) {
      throw new NotFoundException('Convite inválido ou expirado');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: invitation.email },
      select: { id: true },
    });

    return {
      tenantName: invitation.tenant.name,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      hasAccount: Boolean(existingUser),
    };
  }
}
