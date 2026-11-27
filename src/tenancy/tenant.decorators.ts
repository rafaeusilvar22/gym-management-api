import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '../generated/prisma/enums.js';
import type { TenantContext } from './tenant.types.js';

export const TENANT_ACCESS_KEY = 'tenantAccess';

// Declara quem pode acessar a rota dentro do tenant informado em X-Tenant-Id.
// Sem papéis listados, qualquer vínculo ativo tem acesso.
export const TenantAccess = (...roles: Role[]) => SetMetadata(TENANT_ACCESS_KEY, roles);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => ctx.switchToHttp().getRequest().tenant,
);
