import { z } from 'zod';

const digitsOnly = (value: string) => value.replace(/\D/g, '');
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use uma cor hex, ex: #3B82F6');
const uf = z.string().regex(/^[A-Z]{2}$/, 'UF deve ter 2 letras maiúsculas');
const text = (max: number) => z.string().trim().min(1).max(max);
const nullable = <T extends z.ZodType>(schema: T) => z.union([z.null(), schema]);

// Campos que o dono da academia pode alterar. Enviar null remove o valor.
export const updateTenantProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    cnpj: nullable(
      z
        .string()
        .transform(digitsOnly)
        .pipe(z.string().length(14, 'CNPJ deve ter 14 dígitos')),
    ).optional(),
    phone: nullable(
      z
        .string()
        .transform(digitsOnly)
        .pipe(z.string().regex(/^\d{10,11}$/, 'Telefone deve ter 10 ou 11 dígitos')),
    ).optional(),
    zipCode: nullable(
      z
        .string()
        .transform(digitsOnly)
        .pipe(z.string().length(8, 'CEP deve ter 8 dígitos')),
    ).optional(),
    street: nullable(text(120)).optional(),
    number: nullable(text(20)).optional(),
    complement: nullable(text(120)).optional(),
    neighborhood: nullable(text(120)).optional(),
    state: uf.optional(),
    city: z.string().trim().min(2).max(120).optional(),
    branding: z
      .object({
        primaryColor: hexColor,
        secondaryColor: hexColor,
      })
      .optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Nada para atualizar');

export type UpdateTenantProfileInput = z.infer<typeof updateTenantProfileSchema>;
