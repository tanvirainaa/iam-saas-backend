import { Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { rolesService } from './service';
import { createRoleSchema, updateRolePermissionsSchema } from './dto';
import { AuthedRequest } from '../../middleware/auth';

export const rolesController = {
  list: asyncHandler(async (req: AuthedRequest, res: Response) => {
    res.json(await rolesService.list(req.user!.tenantId));
  }),

  create: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const dto = createRoleSchema.parse(req.body);
    const role = await rolesService.create(req.user!.tenantId, dto);
    res.status(201).json(role);
  }),

  updatePermissions: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const dto = updateRolePermissionsSchema.parse(req.body);
    const role = await rolesService.updatePermissions(req.user!.tenantId, req.params.id, dto);
    res.json(role);
  }),
};
