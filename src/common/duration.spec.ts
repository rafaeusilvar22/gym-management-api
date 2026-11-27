import { describe, expect, it } from 'vitest';
import { parseDurationToSeconds } from './duration.js';

describe('parseDurationToSeconds', () => {
  it('converte unidades comuns para segundos', () => {
    expect(parseDurationToSeconds('15m')).toBe(900);
    expect(parseDurationToSeconds('1h')).toBe(3600);
    expect(parseDurationToSeconds('30d')).toBe(2592000);
  });

  it('recusa formatos inválidos', () => {
    expect(() => parseDurationToSeconds('abc')).toThrow(/Duração inválida/);
    expect(() => parseDurationToSeconds('10w')).toThrow(/Duração inválida/);
  });
});
