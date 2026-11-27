import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';

// Usado após o AuthGuard global, então request.user já existe quando a rota é protegida.
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();

    if (!request.user?.isPlatformAdmin) {
      throw new ForbiddenException('Apenas administradores da plataforma');
    }

    return true;
  }
}
