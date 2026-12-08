import { z } from 'zod';

const modalityName = z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(60);

export const createModalitySchema = z.object({
  name: modalityName,
});

export const updateModalitySchema = z
  .object({
    name: modalityName.optional(),
    active: z.boolean().optional(),
  })
  .refine((value) => value.name !== undefined || value.active !== undefined, 'Nada para atualizar');

export type CreateModalityInput = z.infer<typeof createModalitySchema>;
export type UpdateModalityInput = z.infer<typeof updateModalitySchema>;
