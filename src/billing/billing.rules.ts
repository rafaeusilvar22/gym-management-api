export const PERIOD_MONTHS = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMIANNUAL: 6,
  ANNUAL: 12,
} as const;

export type BillingPeriodKey = keyof typeof PERIOD_MONTHS;

// Vencimentos a menos de tantos dias de hoje aparecem como "vence em breve".
export const DUE_SOON_DAYS = 5;

export type PaymentStatus = 'EM_DIA' | 'VENCE_EM_BREVE' | 'ATRASADO';

// Datas de calendário são tratadas em UTC à meia-noite, como o Prisma devolve @db.Date.
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const day = date.getUTCDate();
  const lastDayOfTarget = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  // Mantém o dia quando existe no mês de destino (ex.: 31 de janeiro + 1 mês = 28 de fevereiro).
  return new Date(Date.UTC(year, month, Math.min(day, lastDayOfTarget)));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

// Último dia coberto por um pagamento que começa em `start`.
export function periodEnd(start: Date, periodicity: BillingPeriodKey): Date {
  return addDays(addMonths(start, PERIOD_MONTHS[periodicity]), -1);
}

export function dueStatus(nextDueDate: Date, today: Date): PaymentStatus {
  if (nextDueDate.getTime() < today.getTime()) return 'ATRASADO';
  if (nextDueDate.getTime() <= addDays(today, DUE_SOON_DAYS).getTime()) return 'VENCE_EM_BREVE';
  return 'EM_DIA';
}

// Data de hoje no fuso de São Paulo, como data de calendário em UTC à meia-noite.
export function todayInSaoPaulo(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);

  const [year, month, day] = parts as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day));
}
