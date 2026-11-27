import { describe, expect, it } from 'vitest';
import { PasswordService } from './password.service.js';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('verifica a senha correta', async () => {
    const hash = await service.hash('senha-segura-123');
    expect(await service.verify('senha-segura-123', hash)).toBe(true);
  });

  it('recusa senha incorreta', async () => {
    const hash = await service.hash('senha-segura-123');
    expect(await service.verify('outra-senha', hash)).toBe(false);
  });

  it('gera hashes diferentes para a mesma senha (salt aleatório)', async () => {
    const a = await service.hash('mesma-senha');
    const b = await service.hash('mesma-senha');
    expect(a).not.toBe(b);
  });

  it('recusa hash em formato desconhecido', async () => {
    expect(await service.verify('qualquer', 'formato-invalido')).toBe(false);
  });
});
