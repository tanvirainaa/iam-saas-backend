import { requirePermission } from '../../src/middleware/rbac';
import { prisma } from '../../src/config/db';
import { redis } from '../../src/config/redis';

jest.mock('../../src/config/db', () => ({
  prisma: { rolePermission: { findMany: jest.fn() } },
}));
jest.mock('../../src/config/redis', () => ({
  redis: { get: jest.fn(), set: jest.fn(), del: jest.fn() },
}));

function mockReqRes(roleId = 'r1') {
  const req: any = { user: { userId: 'u1', tenantId: 't1', roleId } };
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  return { req, res, next };
}

describe('requirePermission middleware', () => {
  afterEach(() => jest.clearAllMocks());

  it('calls next() when the role has the permission (cache miss -> DB)', async () => {
    (redis.get as jest.Mock).mockResolvedValue(null);
    (prisma.rolePermission.findMany as jest.Mock).mockResolvedValue([
      { permission: { name: 'users:read' } },
    ]);
    const { req, res, next } = mockReqRes();

    await requirePermission('users:read')(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(redis.set).toHaveBeenCalled();
  });

  it('uses cached permissions on a cache hit, skipping the DB', async () => {
    (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(['users:read']));
    const { req, res, next } = mockReqRes();

    await requirePermission('users:read')(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(prisma.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it('rejects with 403 when the permission is missing', async () => {
    (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(['users:read']));
    const { req, res, next } = mockReqRes();

    await requirePermission('users:delete')(req, res, next);

    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(403);
  });
});
