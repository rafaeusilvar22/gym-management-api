import { describe, expect, it } from 'vitest';
import { addMonths, dueStatus, periodEnd, todayInSaoPaulo } from './billing.rules.js';

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('billing rules', () => {
  it('soma meses mantendo o dia quando possível', () => {
    expect(addMonths(utc('2026-03-10'), 6)).toEqual(utc('2026-09-10'));
  });

  it('ajusta o dia para o último dia do mês de destino', () => {
    expect(addMonths(utc('2026-01-31'), 1)).toEqual(utc('2026-02-28'));
  });

  it('calcula o fim do período semestral', () => {
    expect(periodEnd(utc('2026-03-01'), 'SEMIANNUAL')).toEqual(utc('2026-08-31'));
  });

  it('marca como atrasado quando o vencimento já passou', () => {
    expect(dueStatus(utc('2026-11-20'), utc('2026-11-28'))).toBe('ATRASADO');
  });

  it('marca como vence em breve dentro da janela de aviso', () => {
    expect(dueStatus(utc('2026-12-02'), utc('2026-11-28'))).toBe('VENCE_EM_BREVE');
  });

  it('marca como em dia quando o vencimento está distante', () => {
    expect(dueStatus(utc('2026-12-20'), utc('2026-11-28'))).toBe('EM_DIA');
  });

  it('retorna a data de São Paulo à meia-noite UTC', () => {
    // 02:00 UTC de 28/11 ainda é 27/11 em São Paulo.
    expect(todayInSaoPaulo(new Date('2026-11-28T02:00:00Z'))).toEqual(utc('2026-11-27'));
  });
});
