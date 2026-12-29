import { errorHandler } from '../../src/middleware/errorHandler';
import { requirePermission, invalidateRolePermissionsCache } from '../../src/middleware/rbac';
import { tenantsService } from '../../src/modules/tenants/service';
import { prisma } from '../../src/config/db';
import { redis } from '../../src/config/redis';
import { rateLimitKey, authLimit, globalLimit } from '../../src/utils/rateLimitHelpers';

jest.mock('../../src/config/db', () => ({
  prisma: { tenant: { findUnique: jest.fn() }, rolePermission: { findMany: jest.fn() } },
}));
jest.mock('../../src/config/redis', () => ({
  redis: { get: jest.fn(), set: jest.fn(), del: jest.fn() },
}));

afterEach(() => jest.clearAllMocks());

describe('errorHandler', () => {
  it('returns 500 for unexpected errors', () => {
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    errorHandler(new Error('boom'), {} as any, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('requirePermission edge cases', () => {
  it('rejects with 401 when req.user is missing', async () => {
    const next = jest.fn();
    await requirePermission('users:read')({} as any, {} as any, next);
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it('forwards unexpected errors (e.g. Redis down)', async () => {
    (redis.get as jest.Mock).mockRejectedValue(new Error('redis down'));
    const next = jest.fn();
    await requirePermission('users:read')({ user: { roleId: 'r1' } } as any, {} as any, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('invalidates the cached role permissions', async () => {
    await invalidateRolePermissionsCache('r1');
    expect(redis.del).toHaveBeenCalledWith('role:r1:permissions');
  });
});

describe('tenantsService.getCurrent', () => {
  it('throws 404 when the tenant does not exist', async () => {
    (prisma.tenant.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(tenantsService.getCurrent('t1')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('rate limit helpers', () => {
  it('keys by tenant, then IP, then anonymous', () => {
    expect(rateLimitKey({ user: { tenantId: 't1' }, ip: '1.1.1.1' })).toBe('t1');
    expect(rateLimitKey({ ip: '1.1.1.1' })).toBe('1.1.1.1');
    expect(rateLimitKey({})).toBe('anonymous');
  });

  it('uses strict limits outside tests', () => {
    expect(authLimit('production')).toBe(10);
    expect(authLimit('test')).toBe(1000);
    expect(globalLimit('production')).toBe(100);
    expect(globalLimit('test')).toBe(10000);
  });
});