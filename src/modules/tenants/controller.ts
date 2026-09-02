import { Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { tenantsService } from './service';
import { AuthedRequest } from '../../middleware/auth';

export const tenantsController = {
  getCurrent: asyncHandler(async (req: AuthedRequest, res: Response) => {
    res.json(await tenantsService.getCurrent(req.user!.tenantId));
  }),
};
