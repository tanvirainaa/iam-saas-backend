import { authService } from '../../src/modules/auth/service';
import { prisma } from '../../src/config/db';
import { redis } from '../../src/config/redis';
import * as password from '../../src/utils/password';

jest.mock('../../src/config/db', () => ({
  prisma: {
    user: { findFirst: jest.fn() },
  },
}));

jest.mock('../../src/config/redis', () => ({
  redis: { set: jest.fn(), get: jest.fn(), del: jest.fn() },
}));

describe('AuthService.login', () => {
  afterEach(() => jest.clearAllMocks());

  it('rejects when the user does not exist', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(authService.login({ email: 'x@x.com', password: 'wrongpass' }))
      .rejects.toThrow('Invalid credentials');
  });

  it('rejects an invalid password', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: 'u1', tenantId: 't1', roleId: 'r1', email: 'x@x.com',
      passwordHash: 'hashed', role: { name: 'admin' },
    });
    jest.spyOn(password, 'comparePassword').mockResolvedValue(false);

    await expect(authService.login({ email: 'x@x.com', password: 'wrongpass' }))
      .rejects.toThrow('Invalid credentials');
  });

  it('issues a token pair on valid credentials', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: 'u1', tenantId: 't1', roleId: 'r1', email: 'x@x.com',
      passwordHash: 'hashed', role: { name: 'admin' },
    });
    jest.spyOn(password, 'comparePassword').mockResolvedValue(true);
    (redis.set as jest.Mock).mockResolvedValue('OK');

    const result = await authService.login({ email: 'x@x.com', password: 'correct' });

    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(result.user.email).toBe('x@x.com');
  });
});
