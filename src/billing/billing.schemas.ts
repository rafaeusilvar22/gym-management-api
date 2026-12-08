import { z } from 'zod';

const nullable = <T extends z.ZodType>(schema: T) => z.union([z.null(), schema]);
const periodicity = z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']);
const priceCents = z.number().int().min(100, 'Valor mínimo é R$ 1,00').max(10_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const phoneDigits = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,11}$/, 'Telefone deve ter 10 ou 11 dígitos'));

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(60),
  priceCents,
  periodicity,
});

export const updatePlanSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    priceCents: priceCents.optional(),
    active: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Nada para atualizar');

export const createStudentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: nullable(z.email()).optional(),
  phone: nullable(phoneDigits).optional(),
});

export const updateStudentSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: nullable(z.email()).optional(),
    phone: nullable(phoneDigits).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Nada para atualizar');

export const createContractSchema = z.object({
  planId: z.uuid(),
  startDate: isoDate,
});

export const upcomingDuesQuerySchema = z.object({
  days: z.coerce.number().int().min(0).max(90).default(7),
});

export const createPaymentSchema = z.object({
  method: z.enum(['CASH', 'PIX', 'CARD', 'TRANSFER', 'OTHER']),
  // Quantos períodos seguidos o pagamento cobre (ex.: 3 mensalidades de uma vez).
  periods: z.number().int().min(1).max(12).default(1),
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type CreateContractInput = z.infer<typeof createContractSchema>;
export type UpcomingDuesQuery = z.infer<typeof upcomingDuesQuerySchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
