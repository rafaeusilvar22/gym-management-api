import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TokenService } from './tokens.service.js';

function buildService(refreshDelegate: Record<string, ReturnType<typeof vi.fn>>, tx = { refreshToken: refreshDelegate }) {
  const prisma = {
    $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    refreshToken: refreshDelegate,
  };
  const config = {
    getOrThrow: (key: string) => (key === 'JWT_REFRESH_TTL' ? '30d' : 'x'.repeat(32)),
  };
  return new TokenService({} as never, config as never, prisma as never);
}

describe('TokenService.rotateRefreshToken', () => {
  it('rejeita token desconhecido', async () => {
    const service = buildService({
      findUnique: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn(),
      create: vi.fn(),
    });

    await expect(service.rotateRefreshToken('nao-existe')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('revoga todas as sessões do usuário quando um token revogado é reutilizado', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 2 });
    const service = buildService({
      findUnique: vi.fn().mockResolvedValue({
        id: 't1',
        userId: 'u1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      }),
      updateMany,
      create: vi.fn(),
    });

    await expect(service.rotateRefreshToken('token-reusado')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('rejeita token expirado', async () => {
    const service = buildService({
      findUnique: vi.fn().mockResolvedValue({
        id: 't1',
        userId: 'u1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      }),
      updateMany: vi.fn(),
      create: vi.fn(),
    });

    await expect(service.rotateRefreshToken('expirado')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('gera um novo token e revoga o anterior', async () => {
    const create = vi.fn().mockResolvedValue({});
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const service = buildService({
      findUnique: vi.fn().mockResolvedValue({
        id: 't1',
        userId: 'u1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      }),
      updateMany,
      create,
    });

    const result = await service.rotateRefreshToken('token-valido');

    expect(result.userId).toBe('u1');
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 't1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(create).toHaveBeenCalledOnce();
  });
});
