import { Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { usersService } from './service';
import { updateUserSchema } from './dto';
import { AuthedRequest } from '../../middleware/auth';

export const usersController = {
  list: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const users = await usersService.list(req.user!.tenantId);
    res.json(users);
  }),

  getById: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const user = await usersService.getById(req.user!.tenantId, req.params.id);
    res.json(user);
  }),

  update: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const dto = updateUserSchema.parse(req.body);
    const user = await usersService.update(req.user!.tenantId, req.params.id, dto);
    res.json(user);
  }),

  remove: asyncHandler(async (req: AuthedRequest, res: Response) => {
    await usersService.remove(req.user!.tenantId, req.params.id);
    res.status(204).send();
  }),
};
