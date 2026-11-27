import { z } from 'zod';

export const createTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Use apenas letras minúsculas, números e hífens'),
  type: z.enum(['GYM', 'PERSONAL_TRAINER']),
  ownerEmail: z.email(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
