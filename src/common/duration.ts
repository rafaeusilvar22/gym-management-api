const UNIT_IN_SECONDS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

export function parseDurationToSeconds(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim());

  if (!match) {
    throw new Error(`Duração inválida: "${value}". Use formatos como 15m, 1h ou 30d.`);
  }

  return Number(match[1]) * UNIT_IN_SECONDS[match[2]];
}
