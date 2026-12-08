import { z } from 'zod';

export const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(['TRAINER', 'RECEPTIONIST', 'STUDENT']),
});

export const acceptInvitationSchema = z.object({
  password: z.string().min(8),
  name: z.string().min(1).max(120).optional(),
});

export type InviteInput = z.infer<typeof inviteSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
