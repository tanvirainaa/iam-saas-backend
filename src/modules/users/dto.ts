import { z } from 'zod';

export const updateUserSchema = z.object({
  roleId: z.string().uuid().optional(),
  email: z.string().email().optional(),
});
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
