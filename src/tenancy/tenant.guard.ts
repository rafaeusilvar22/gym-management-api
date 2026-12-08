import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/enums.js';
import { MembershipStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { TENANT_ACCESS_KEY } from './tenant.decorators.js';
import type { TenantContext } from './tenant.types.js';

// Usado com @UseGuards(TenantGuard) em controllers que atuam dentro de um tenant.
// Roda depois do AuthGuard global, então request.user já existe.
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowedRoles = this.reflector.getAllAndOverride<Role[] | undefined>(TENANT_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Falha fechada: rota que usa o guard sem @TenantAccess é recusada.
    if (!allowedRoles) {
      throw new ForbiddenException('Rota sem regra de acesso ao tenant');
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser; tenant?: TenantContext }>();

    if (!request.user) {
      throw new UnauthorizedException();
    }

    const tenantId = request.headers['x-tenant-id'];

    if (typeof tenantId !== 'string' || tenantId.length === 0) {
      throw new BadRequestException('Header X-Tenant-Id é obrigatório');
    }

    const membership = await this.prisma.membership.findFirst({
      where: {
        userId: request.user.id,
        tenantId,
        status: MembershipStatus.ACTIVE,
        deletedAt: null,
      },
      select: { role: true, tenant: { select: { status: true } } },
    });

    // 404 tanto para tenant inexistente quanto para vínculo sem acesso,
    // para não revelar quais academias existem.
    if (!membership) {
      throw new NotFoundException('Academia não encontrada');
    }

    // Academia suspensa: ninguém do tenant (dono, professor ou aluno) acessa a API até reativação.
    if (membership.tenant.status === 'SUSPENDED') {
      throw new ForbiddenException('Academia suspensa');
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Sem permissão para esta ação');
    }

    request.tenant = { id: tenantId, role: membership.role };
    return true;
  }
}
