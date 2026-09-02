import { z } from 'zod';

export const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  permissionNames: z.array(z.string()).default([]),
});
export type CreateRoleDto = z.infer<typeof createRoleSchema>;

export const updateRolePermissionsSchema = z.object({
  permissionNames: z.array(z.string()),
});
export type UpdateRolePermissionsDto = z.infer<typeof updateRolePermissionsSchema>;
