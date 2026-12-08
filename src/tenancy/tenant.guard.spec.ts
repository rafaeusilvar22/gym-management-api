import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { TenantGuard } from './tenant.guard.js';

function buildContext(headers: Record<string, string>, user?: { id: string; isPlatformAdmin: boolean }) {
  const request: Record<string, unknown> = { headers, user };
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { context: context as never, request };
}

function buildGuard(
  allowedRoles: string[] | undefined,
  membership: { role: string; tenantStatus?: 'ACTIVE' | 'SUSPENDED' } | null,
) {
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(allowedRoles) } as unknown as Reflector;
  const row = membership && {
    role: membership.role,
    tenant: { status: membership.tenantStatus ?? 'ACTIVE' },
  };
  const prisma = { membership: { findFirst: vi.fn().mockResolvedValue(row) } };
  return new TenantGuard(reflector, prisma as never);
}

const user = { id: 'u1', isPlatformAdmin: false };

describe('TenantGuard', () => {
  it('recusa rota sem @TenantAccess', async () => {
    const guard = buildGuard(undefined, null);
    const { context } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('exige usuário autenticado', async () => {
    const guard = buildGuard([], null);
    const { context } = buildContext({ 'x-tenant-id': 't1' });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('exige o header X-Tenant-Id', async () => {
    const guard = buildGuard([], null);
    const { context } = buildContext({}, user);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('responde 404 quando não há vínculo ativo com o tenant', async () => {
    const guard = buildGuard([], null);
    const { context } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recusa papel que não está na lista permitida', async () => {
    const guard = buildGuard(['OWNER'], { role: 'STUDENT' });
    const { context } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('recusa qualquer papel quando a academia está suspensa', async () => {
    const guard = buildGuard(['OWNER', 'TRAINER', 'STUDENT'], { role: 'OWNER', tenantStatus: 'SUSPENDED' });
    const { context } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('libera o acesso e disponibiliza o tenant na requisição', async () => {
    const guard = buildGuard(['OWNER', 'TRAINER'], { role: 'TRAINER' });
    const { context, request } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.tenant).toEqual({ id: 't1', role: 'TRAINER' });
  });

  it('libera qualquer vínculo ativo quando a rota não lista papéis', async () => {
    const guard = buildGuard([], { role: 'STUDENT' });
    const { context } = buildContext({ 'x-tenant-id': 't1' }, user);

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
