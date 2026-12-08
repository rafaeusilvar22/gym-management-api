import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PasswordService } from '../auth/password.service.js';
import { hashToken } from '../auth/tokens.service.js';
import { normalizeEmail } from '../common/email.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  MAX_RESET_LINKS_PER_HOUR,
  isPasswordResetUsable,
  passwordResetExpiry,
} from './password-resets.rules.js';

const LINK_WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class PasswordResetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  // Gerado pelo super admin. Sem serviço de e-mail, o token volta na resposta
  // para ser enviado manualmente à pessoa.
  async createLink(adminId: string, email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    const recent = await this.prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - LINK_WINDOW_MS) } },
    });

    if (recent >= MAX_RESET_LINKS_PER_HOUR) {
      throw new HttpException(
        'Muitos links gerados para este usuário. Tente novamente mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = passwordResetExpiry();

    // Só o link mais recente vale: os anteriores ainda não usados são removidos.
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PASSWORD_RESET_LINK_CREATED',
          payload: { userId: user.id },
        },
      }),
    ]);

    return { email: user.email, token, expiresAt };
  }

  async getPublicInfo(token: string) {
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { email: true } } },
    });

    if (!stored || !isPasswordResetUsable(stored)) {
      throw new NotFoundException('Link inválido ou expirado');
    }

    return { email: stored.user.email, expiresAt: stored.expiresAt };
  }

  // Troca a senha, encerra todas as sessões do usuário e consome o link.
  // O consumo acontece com updateMany condicionado a usedAt nulo, então dois
  // envios simultâneos do mesmo link não conseguem trocar a senha duas vezes.
  async reset(token: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);

    const applied = await this.prisma.$transaction(async (tx) => {
      const stored = await tx.passwordResetToken.findUnique({
        where: { tokenHash: hashToken(token) },
      });

      if (!stored || !isPasswordResetUsable(stored)) {
        return false;
      }

      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: stored.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      if (count !== 1) {
        return false;
      }

      await tx.user.update({ where: { id: stored.userId }, data: { passwordHash } });
      await tx.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: { actorId: stored.userId, action: 'PASSWORD_RESET_COMPLETED' },
      });

      return true;
    });

    if (!applied) {
      throw new NotFoundException('Link inválido ou expirado');
    }
  }
}
