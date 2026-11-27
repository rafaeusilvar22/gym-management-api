import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PlatformAdminGuard } from './platform-admin.guard.js';

function contextWithUser(user?: { id: string; isPlatformAdmin: boolean }) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as never;
}

describe('PlatformAdminGuard', () => {
  const guard = new PlatformAdminGuard();

  it('libera administrador da plataforma', () => {
    expect(guard.canActivate(contextWithUser({ id: 'u1', isPlatformAdmin: true }))).toBe(true);
  });

  it('recusa usuário comum', () => {
    expect(() => guard.canActivate(contextWithUser({ id: 'u2', isPlatformAdmin: false }))).toThrow(ForbiddenException);
  });

  it('recusa requisição sem usuário', () => {
    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(ForbiddenException);
  });
});
