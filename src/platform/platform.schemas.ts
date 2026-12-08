import { z } from 'zod';

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use uma cor hex, ex: #3B82F6');
const cnpjDigits = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().length(14, 'CNPJ deve ter 14 dígitos'));
const uf = z.string().regex(/^[A-Z]{2}$/, 'UF deve ter 2 letras maiúsculas');
const branding = z.object({
  primaryColor: hexColor,
  secondaryColor: hexColor,
});

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Use apenas letras minúsculas, números e hífens'),
  type: z.enum(['GYM', 'PERSONAL_TRAINER']),
  cnpj: cnpjDigits.optional(),
  state: uf,
  city: z.string().trim().min(2).max(120),
  branding: branding.optional(),
  ownerEmail: z.email(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;

// Slug e tipo não mudam depois do cadastro. CNPJ null remove o valor.
export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    cnpj: z.union([z.null(), cnpjDigits]).optional(),
    state: uf.optional(),
    city: z.string().trim().min(2).max(120).optional(),
    branding: branding.optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Nada para atualizar');

export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;

export const reissueOwnerInvitationSchema = z.object({
  email: z.email(),
});

export type ReissueOwnerInvitationInput = z.infer<typeof reissueOwnerInvitationSchema>;

export const listTenantsQuerySchema = z.object({
  type: z.enum(['GYM', 'PERSONAL_TRAINER']).optional(),
});

export const auditLogsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
