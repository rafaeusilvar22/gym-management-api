import { z } from 'zod';

const nullable = <T extends z.ZodType>(schema: T) => z.union([z.null(), schema]);

// Dados do professor dentro da academia. Enviar null remove o valor.
export const updateTrainerSchema = z
  .object({
    phone: nullable(
      z
        .string()
        .transform((value) => value.replace(/\D/g, ''))
        .pipe(z.string().regex(/^\d{10,11}$/, 'Telefone deve ter 10 ou 11 dígitos')),
    ).optional(),
    cref: nullable(z.string().trim().min(3).max(30)).optional(),
    // Modalidades ensinadas pelo professor. Substitui a seleção anterior.
    modalityIds: z.array(z.uuid()).max(30).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Nada para atualizar');

export type UpdateTrainerInput = z.infer<typeof updateTrainerSchema>;
