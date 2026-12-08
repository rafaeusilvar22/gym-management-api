import { z } from 'zod';

export const updateMembershipSchema = z
  .object({
    role: z.enum(['OWNER', 'TRAINER', 'RECEPTIONIST', 'STUDENT']).optional(),
    status: z.enum(['ACTIVE', 'ENDED']).optional(),
  })
  .refine((value) => value.role !== undefined || value.status !== undefined, {
    message: 'Informe role ou status',
  });

export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
