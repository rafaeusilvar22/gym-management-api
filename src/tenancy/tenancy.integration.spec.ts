import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { TenantGuard } from './tenant.guard.js';
import { scopeToTenant } from './tenant-scope.js';

// Requer o Postgres do Docker rodando. Use: npm run test:integration
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const suffix = randomUUID().slice(0, 8);
const ids = {
  tenantA: randomUUID(),
  tenantB: randomUUID(),
  owner: randomUUID(),
  studentB: randomUUID(),
  ended: randomUUID(),
  outsider: randomUUID(),
};
let membershipBId = '';

function guardFor(roles: string[]) {
  const reflector = { getAllAndOverride: () => roles } as unknown as Reflector;
  return new TenantGuard(reflector, prisma as unknown as PrismaService);
}

function ctx(tenantId: string, userId: string) {
  const request: Record<string, unknown> = {
    headers: { 'x-tenant-id': tenantId },
    user: { id: userId, isPlatformAdmin: false },
  };
  return {
    request,
    context: {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as never,
  };
}

beforeAll(async () => {
  await prisma.tenant.createMany({
    data: [
      { id: ids.tenantA, slug: `a-${suffix}`, name: 'Academia A', type: 'GYM' },
      { id: ids.tenantB, slug: `b-${suffix}`, name: 'Academia B', type: 'GYM' },
    ],
  });

  await prisma.user.createMany({
    data: ['owner', 'studentB', 'ended', 'outsider'].map((name) => ({
      id: ids[name as keyof typeof ids],
      email: `${name}-${suffix}@test.local`,
      passwordHash: 'not-used',
    })),
  });

  const memberships = await prisma.membership.createManyAndReturn({
    data: [
      { userId: ids.owner, tenantId: ids.tenantA, role: 'OWNER' },
      { userId: ids.studentB, tenantId: ids.tenantB, role: 'STUDENT' },
      { userId: ids.ended, tenantId: ids.tenantA, role: 'STUDENT', status: 'ENDED', endedAt: new Date() },
    ],
  });
  membershipBId = memberships.find((m) => m.userId === ids.studentB)!.id;
});

afterAll(async () => {
  await prisma.membership.deleteMany({ where: { tenantId: { in: [ids.tenantA, ids.tenantB] } } });
  await prisma.tenant.deleteMany({ where: { id: { in: [ids.tenantA, ids.tenantB] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
  await prisma.$disconnect();
});

describe('isolamento de dados entre tenants', () => {
  it('leitura escopada só retorna vínculos do próprio tenant', async () => {
    const scoped = scopeToTenant(prisma as unknown as PrismaService, ids.tenantA);
    const rows = await scoped.membership.findMany();

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.tenantId === ids.tenantA)).toBe(true);
    expect(rows.some((row) => row.userId === ids.studentB)).toBe(false);
  });

  it('create escopado grava no tenant do cliente, mesmo que outro seja informado', async () => {
    const scoped = scopeToTenant(prisma as unknown as PrismaService, ids.tenantA);
    const created = await scoped.membership.create({
      data: { userId: ids.outsider, tenantId: ids.tenantB, role: 'STUDENT' },
    });

    expect(created.tenantId).toBe(ids.tenantA);
    expect(await prisma.membership.findFirst({ where: { userId: ids.outsider, tenantId: ids.tenantB } })).toBeNull();
  });

  it('update escopado não altera vínculo de outro tenant', async () => {
    const scoped = scopeToTenant(prisma as unknown as PrismaService, ids.tenantA);
    const result = await scoped.membership.updateMany({
      where: { userId: ids.studentB },
      data: { status: 'ENDED' },
    });

    expect(result.count).toBe(0);
    const untouched = await prisma.membership.findUnique({ where: { id: membershipBId } });
    expect(untouched?.status).toBe('ACTIVE');
  });

  it('findUnique escopado não encontra registro de outro tenant pelo id', async () => {
    const scoped = scopeToTenant(prisma as unknown as PrismaService, ids.tenantA);

    expect(await scoped.membership.findUnique({ where: { id: membershipBId } })).toBeNull();
  });
});

describe('TenantGuard com banco real', () => {
  it('libera o dono no próprio tenant', async () => {
    const { context, request } = ctx(ids.tenantA, ids.owner);

    await expect(guardFor([]).canActivate(context)).resolves.toBe(true);
    expect(request.tenant).toEqual({ id: ids.tenantA, role: 'OWNER' });
  });

  it('responde 404 para aluno com vínculo encerrado', async () => {
    const { context } = ctx(ids.tenantA, ids.ended);

    await expect(guardFor([]).canActivate(context)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde 404 para usuário sem vínculo com o tenant', async () => {
    const { context } = ctx(ids.tenantA, ids.studentB);

    await expect(guardFor([]).canActivate(context)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recusa aluno que tenta uma rota exclusiva de OWNER no próprio tenant', async () => {
    const { context } = ctx(ids.tenantB, ids.studentB);

    await expect(guardFor(['OWNER']).canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
