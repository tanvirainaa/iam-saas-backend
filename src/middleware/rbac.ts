import { Response, NextFunction } from 'express';
import { AuthedRequest } from './auth';
import { prisma } from '../config/db';
import { redis } from '../config/redis';
import { AppError } from '../utils/asyncHandler';

const CACHE_TTL_SECONDS = 300; // 5 min

async function getPermissionsForRole(roleId: string): Promise<string[]> {
  const cacheKey = `role:${roleId}:permissions`;
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const rolePerms = await prisma.rolePermission.findMany({
    where: { roleId },
    include: { permission: true },
  });
  const names = rolePerms.map((rp: (typeof rolePerms)[number]) => rp.permission.name);

  await redis.set(cacheKey, JSON.stringify(names), 'EX', CACHE_TTL_SECONDS);
  return names;
}

/** Call when a role's permissions change, so stale cache isn't served. */
export async function invalidateRolePermissionsCache(roleId: string): Promise<void> {
  await redis.del(`role:${roleId}:permissions`);
}

export const requirePermission = (permission: string) =>
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, 'Unauthenticated'));
    try {
      const perms = await getPermissionsForRole(req.user.roleId);
      if (!perms.includes(permission)) {
        return next(new AppError(403, 'Forbidden: missing permission ' + permission));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
