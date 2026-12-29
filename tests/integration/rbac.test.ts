import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';
import { hashPassword } from '../../src/utils/password';

// Requires a migrated test DATABASE_URL + Redis, see auth.test.ts.

async function cleanupTenant(tenantName: string) {
  const tenant = await prisma.tenant.findFirst({ where: { name: tenantName } });
  if (tenant) {
    await prisma.user.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.role.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }
}

describe('RBAC enforcement', () => {
  const tenantName = `tenant-rbac-${Date.now()}`;
  const adminEmail = `admin+${Date.now()}@example.com`;
  const viewerEmail = `viewer+${Date.now()}@example.com`;
  const viewerPassword = 'ViewerPass123';
  let adminToken: string;
  let tenantId: string;
  let viewerToken: string;

  beforeAll(async () => {
    const reg = await request(app)
      .post('/auth/register')
      .send({ tenantName, email: adminEmail, password: 'SuperSecret123' });
    adminToken = reg.body.accessToken;
    tenantId = reg.body.tenant.id;

    // Create a viewer role with only users:read, then a viewer user under it.
    const roleRes = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'viewer', permissionNames: ['users:read'] });

    await prisma.user.create({
      data: {
        tenantId,
        email: viewerEmail,
        passwordHash: await hashPassword(viewerPassword),
        roleId: roleRes.body.id,
      },
    });

    const login = await request(app).post('/auth/login').send({ email: viewerEmail, password: viewerPassword });
    viewerToken = login.body.accessToken;
  });

  afterAll(async () => {
    await cleanupTenant(tenantName);
    await prisma.$disconnect();
  });

  it('admin can list users (has users:read)', async () => {
    const res = await request(app).get('/users').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });

  it('rejects requests with no token', async () => {
    const res = await request(app).get('/users');
    expect(res.status).toBe(401);
  });

  it('viewer (users:read only) can list users', async () => {
    const res = await request(app).get('/users').set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(200);
  });

  it('viewer cannot delete users (lacks users:delete)', async () => {
    const res = await request(app)
      .delete('/users/nonexistent-id')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(403);
  });

  it('viewer cannot create roles (lacks roles:write)', async () => {
    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ name: 'sneaky-role', permissionNames: [] });
    expect(res.status).toBe(403);
  });
});