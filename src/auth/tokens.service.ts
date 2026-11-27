import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { parseDurationToSeconds } from '../common/duration.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AccessTokenPayload, AuthUser } from './auth.types.js';

export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

type RefreshTokenDelegate = PrismaService['refreshToken'];

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async issueAccessToken(user: AuthUser): Promise<string> {
    const payload: AccessTokenPayload = { sub: user.id, adm: user.isPlatformAdmin };

    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: parseDurationToSeconds(this.config.getOrThrow<string>('JWT_ACCESS_TTL')),
    });
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwt.verifyAsync<AccessTokenPayload>(token, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async issueRefreshToken(
    userId: string,
    db: { refreshToken: RefreshTokenDelegate } = this.prisma,
  ): Promise<string> {
    const raw = randomBytes(32).toString('base64url');
    const ttlSeconds = parseDurationToSeconds(this.config.getOrThrow<string>('JWT_REFRESH_TTL'));

    await db.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      },
    });

    return raw;
  }

  // Troca um refresh token válido por outro. O anterior fica revogado.
  // Se um token já revogado for apresentado de novo, todas as sessões do
  // usuário são revogadas, porque o token pode ter vazado.
  async rotateRefreshToken(raw: string): Promise<{ userId: string; refreshToken: string }> {
    const tokenHash = hashToken(raw);

    // Não lançamos erro dentro da transação: o rollback desfaria a revogação
    // das sessões no caso de reuso.
    const result = await this.prisma.$transaction(async (tx) => {
      const stored = await tx.refreshToken.findUnique({ where: { tokenHash } });

      if (!stored) {
        return null;
      }

      if (stored.revokedAt) {
        await tx.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        return null;
      }

      if (stored.expiresAt <= new Date()) {
        return null;
      }

      const { count } = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (count !== 1) {
        return null;
      }

      const refreshToken = await this.issueRefreshToken(stored.userId, tx);
      return { userId: stored.userId, refreshToken };
    });

    if (!result) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    return result;
  }

  async revokeRefreshToken(raw: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
