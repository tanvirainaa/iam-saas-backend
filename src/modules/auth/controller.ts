import { Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { authService } from './service';
import { registerSchema, loginSchema, refreshSchema } from './dto';
import { AuthedRequest } from '../../middleware/auth';

export const authController = {
  register: asyncHandler(async (req, res: Response) => {
    const dto = registerSchema.parse(req.body);
    const result = await authService.register(dto);
    res.status(201).json(result);
  }),

  login: asyncHandler(async (req, res: Response) => {
    const dto = loginSchema.parse(req.body);
    const result = await authService.login(dto);
    res.status(200).json(result);
  }),

  refresh: asyncHandler(async (req, res: Response) => {
    const dto = refreshSchema.parse(req.body);
    const result = await authService.refresh(dto.refreshToken);
    res.status(200).json(result);
  }),

  logout: asyncHandler(async (req: AuthedRequest, res: Response) => {
    const dto = refreshSchema.parse(req.body);
    await authService.logout(req.user!.userId, dto.refreshToken);
    res.status(204).send();
  }),
};
