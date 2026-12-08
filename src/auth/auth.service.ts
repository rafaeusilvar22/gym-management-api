import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './tokens.service.js';

const INVALID_CREDENTIALS = 'Credenciais inválidas';

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    // Compara mesmo quando o usuário não existe, para não revelar e-mails
    // cadastrados pelo tempo de resposta.
    const storedHash = user?.passwordHash ?? (await this.getDummyHash());
    const valid = await this.passwords.verify(password, storedHash);

    if (!user || !valid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const accessToken = await this.tokens.issueAccessToken(user);
    const refreshToken = await this.tokens.issueRefreshToken(user.id);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isPlatformAdmin: user.isPlatformAdmin,
      },
    };
  }

  async refresh(refreshToken: string) {
    const { userId, refreshToken: nextRefreshToken } = await this.tokens.rotateRefreshToken(refreshToken);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    const accessToken = await this.tokens.issueAccessToken(user);
    return { accessToken, refreshToken: nextRefreshToken };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeRefreshToken(refreshToken);
  }

  // Vínculos ativos do usuário. A web usa para decidir qual área mostrar.
  memberships(userId: string) {
    return this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', deletedAt: null },
      orderBy: { startedAt: 'asc' },
      select: {
        role: true,
        tenant: { select: { id: true, name: true, slug: true, type: true, status: true } },
      },
    });
  }

  async me(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, name: true, isPlatformAdmin: true },
    });
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.passwords.hash('senha-inexistente-para-tempo-constante');
    return this.dummyHash;
  }
}
