import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db';
import { redis } from '../../config/redis';
import { hashPassword, comparePassword } from '../../utils/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { AppError } from '../../utils/asyncHandler';
import { RegisterDto, LoginDto } from './dto';
import { env } from '../../config/env';

const ALL_PERMISSIONS = [
  'users:read', 'users:write', 'users:delete',
  'roles:read', 'roles:write',
  'tenants:read', 'tenants:write',
];

function refreshKey(userId: string, tokenId: string) {
  return `refresh:${userId}:${tokenId}`;
}

async function issueTokenPair(userId: string, tenantId: string, roleId: string) {
  const accessToken = signAccessToken({ userId, tenantId, roleId });
  const tokenId = randomUUID();
  const refreshToken = signRefreshToken({ userId, tokenId });
  // Store refresh tokens in Redis (revocable, TTL-bound) rather than trusting the JWT alone.
  await redis.set(refreshKey(userId, tokenId), '1', 'EX', env.refreshTokenTtlSeconds);
  return { accessToken, refreshToken };
}

export const authService = {
  async register(dto: RegisterDto) {
    const existingTenant = await prisma.tenant.findFirst({ where: { name: dto.tenantName } });
    if (existingTenant) throw new AppError(409, 'Tenant name already taken');

    const passwordHash = await hashPassword(dto.password);

    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const tenant = await tx.tenant.create({ data: { name: dto.tenantName } });

      const adminRole = await tx.role.create({
        data: { tenantId: tenant.id, name: 'admin' },
      });

      // Ensure global permission rows exist, then grant all to the tenant's first admin role.
      for (const name of ALL_PERMISSIONS) {
        await tx.permission.upsert({ where: { name }, update: {}, create: { name } });
      }
      const perms = await tx.permission.findMany({ where: { name: { in: ALL_PERMISSIONS } } });
      await tx.rolePermission.createMany({
        data: perms.map((p: { id: string }) => ({ roleId: adminRole.id, permissionId: p.id })),
      });

      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: dto.email,
          passwordHash,
          roleId: adminRole.id,
        },
      });

      return { tenant, user, role: adminRole };
    });

    const tokens = await issueTokenPair(result.user.id, result.tenant.id, result.role.id);
    return {
      tenant: { id: result.tenant.id, name: result.tenant.name },
      user: { id: result.user.id, email: result.user.email, role: result.role.name },
      ...tokens,
    };
  },

  async login(dto: LoginDto) {
    const user = await prisma.user.findFirst({
      where: { email: dto.email },
      include: { role: true },
    });
    if (!user) throw new AppError(401, 'Invalid credentials');

    const valid = await comparePassword(dto.password, user.passwordHash);
    if (!valid) throw new AppError(401, 'Invalid credentials');

    const tokens = await issueTokenPair(user.id, user.tenantId, user.roleId);
    return {
      user: { id: user.id, email: user.email, role: user.role.name },
      ...tokens,
    };
  },

  async refresh(refreshToken: string) {
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new AppError(401, 'Invalid or expired refresh token');
    }
    const key = refreshKey(payload.userId, payload.tokenId);
    const exists = await redis.get(key);
    if (!exists) throw new AppError(401, 'Refresh token revoked or expired');

    // Rotate: invalidate the old token, issue a new pair.
    await redis.del(key);

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) throw new AppError(401, 'User no longer exists');

    return issueTokenPair(user.id, user.tenantId, user.roleId);
  },

  async logout(userId: string, refreshToken: string) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      await redis.del(refreshKey(userId, payload.tokenId));
    } catch {
      // Already invalid/expired — nothing to revoke.
    }
  },
};
