import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';

async function buildService(userOverrides: Record<string, unknown> = {}) {
  const passwords = new PasswordService();
  const passwordHash = await passwords.hash('senha-segura-123');
  const user = {
    id: 'u1',
    email: 'rafael@exemplo.com',
    name: 'Rafael',
    isPlatformAdmin: false,
    passwordHash,
    ...userOverrides,
  };

  const prisma = {
    user: {
      findUnique: vi.fn().mockImplementation(({ where }) =>
        where.email === user.email || where.id === user.id ? Promise.resolve(user) : Promise.resolve(null),
      ),
    },
  };
  const tokens = {
    issueAccessToken: vi.fn().mockResolvedValue('access-token'),
    issueRefreshToken: vi.fn().mockResolvedValue('refresh-token'),
    rotateRefreshToken: vi.fn(),
    revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
  };

  return {
    service: new AuthService(prisma as never, passwords, tokens as never),
    tokens,
  };
}

describe('AuthService.login', () => {
  it('devolve tokens para credenciais válidas, ignorando maiúsculas no e-mail', async () => {
    const { service, tokens } = await buildService();

    const result = await service.login('  Rafael@Exemplo.com ', 'senha-segura-123');

    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toBe('refresh-token');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(tokens.issueRefreshToken).toHaveBeenCalledWith('u1');
  });

  it('recusa senha incorreta com mensagem genérica', async () => {
    const { service } = await buildService();

    await expect(service.login('rafael@exemplo.com', 'errada')).rejects.toThrow(UnauthorizedException);
  });

  it('recusa e-mail desconhecido com a mesma mensagem', async () => {
    const { service } = await buildService();

    await expect(service.login('ninguem@exemplo.com', 'qualquer')).rejects.toThrow('Credenciais inválidas');
  });
});

describe('AuthService.logout', () => {
  it('revoga o refresh token informado', async () => {
    const { service, tokens } = await buildService();

    await service.logout('refresh-token');

    expect(tokens.revokeRefreshToken).toHaveBeenCalledWith('refresh-token');
  });
});
