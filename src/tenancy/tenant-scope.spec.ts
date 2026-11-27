import { describe, expect, it } from 'vitest';
import { scopeOperationArgs } from './tenant-scope.js';

const TENANT_A = 'tenant-a';
const TENANT_B = 'tenant-b';

describe('scopeOperationArgs', () => {
  it('adiciona o tenant ao where de leituras', () => {
    const args = scopeOperationArgs('Membership', 'findMany', { where: { role: 'STUDENT' } }, TENANT_A);

    expect(args).toEqual({ where: { role: 'STUDENT', tenantId: TENANT_A } });
  });

  it('aplica o tenant mesmo sem where informado', () => {
    const args = scopeOperationArgs('Membership', 'findMany', undefined, TENANT_A);

    expect(args).toEqual({ where: { tenantId: TENANT_A } });
  });

  it('sobrescreve o tenantId enviado em create', () => {
    const args = scopeOperationArgs(
      'Membership',
      'create',
      { data: { userId: 'u1', tenantId: TENANT_B, role: 'STUDENT' } },
      TENANT_A,
    );

    expect(args).toEqual({ data: { userId: 'u1', tenantId: TENANT_A, role: 'STUDENT' } });
  });

  it('aplica o tenant em createMany para todas as linhas', () => {
    const args = scopeOperationArgs(
      'Invitation',
      'createMany',
      { data: [{ email: 'a@x.com' }, { email: 'b@x.com', tenantId: TENANT_B }] },
      TENANT_A,
    );

    expect(args).toEqual({
      data: [
        { email: 'a@x.com', tenantId: TENANT_A },
        { email: 'b@x.com', tenantId: TENANT_A },
      ],
    });
  });

  it('aplica o tenant no where e no create de upsert', () => {
    const args = scopeOperationArgs(
      'Membership',
      'upsert',
      { where: { id: 'm1' }, create: { userId: 'u1' }, update: {} },
      TENANT_A,
    );

    expect(args).toMatchObject({
      where: { id: 'm1', tenantId: TENANT_A },
      create: { userId: 'u1', tenantId: TENANT_A },
    });
  });

  it('não altera modelos sem escopo de tenant', () => {
    const args = { where: { id: 'x' } };

    expect(scopeOperationArgs('Tenant', 'findMany', args, TENANT_A)).toBe(args);
  });
});
