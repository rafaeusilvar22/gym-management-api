import { z } from 'zod';

export const createPasswordResetLinkSchema = z.object({
  email: z.email(),
});

export const resetPasswordSchema = z.object({
  password: z.string().min(8).max(128),
});

export type CreatePasswordResetLinkInput = z.infer<typeof createPasswordResetLinkSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
