import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';

// Requires `docker-compose up -d postgres redis` and a migrated test DATABASE_URL.
// Run with: DATABASE_URL=<test-db-url> npm test

async function cleanupTenant(tenantName: string) {
  const tenant = await prisma.tenant.findFirst({ where: { name: tenantName } });
  if (tenant) {
    await prisma.user.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.role.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }
}

describe('POST /auth/register', () => {
  const email = `admin+${Date.now()}@example.com`;
  const tenantName = `tenant-${Date.now()}`;

  afterAll(async () => {
    await cleanupTenant(tenantName);
    await prisma.$disconnect();
  });

  it('creates a tenant and its first admin user', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ tenantName, email, password: 'SuperSecret123' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('admin');
    expect(res.body.accessToken).toBeDefined();
  });

  it('rejects duplicate tenant names', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ tenantName, email: `other+${Date.now()}@example.com`, password: 'SuperSecret123' });

    expect(res.status).toBe(409);
  });
});

describe('POST /auth/login', () => {
  const email = `login+${Date.now()}@example.com`;
  const tenantName = `tenant-login-${Date.now()}`;

  beforeAll(async () => {
    await request(app).post('/auth/register').send({ tenantName, email, password: 'SuperSecret123' });
  });

  afterAll(async () => {
    await cleanupTenant(tenantName);
    await prisma.$disconnect();
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app).post('/auth/login').send({ email, password: 'SuperSecret123' });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  it('rejects a wrong password', async () => {
    const res = await request(app).post('/auth/login').send({ email, password: 'wrongpass' });
    expect(res.status).toBe(401);
  });
});