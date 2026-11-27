import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ensureOwnerRemains } from './memberships.rules.js';

const activeOwner = { role: 'OWNER' as const, status: 'ACTIVE' as const };
const activeStudent = { role: 'STUDENT' as const, status: 'ACTIVE' as const };

describe('ensureOwnerRemains', () => {
  it('bloqueia encerrar o último dono ativo', () => {
    expect(() => ensureOwnerRemains(activeOwner, { status: 'ENDED' }, 1)).toThrow(ConflictException);
  });

  it('bloqueia rebaixar o último dono ativo', () => {
    expect(() => ensureOwnerRemains(activeOwner, { role: 'TRAINER' }, 1)).toThrow(ConflictException);
  });

  it('permite encerrar um dono quando existe outro dono ativo', () => {
    expect(() => ensureOwnerRemains(activeOwner, { status: 'ENDED' }, 2)).not.toThrow();
  });

  it('não interfere em alterações de quem não é dono', () => {
    expect(() => ensureOwnerRemains(activeStudent, { status: 'ENDED' }, 1)).not.toThrow();
  });
});
