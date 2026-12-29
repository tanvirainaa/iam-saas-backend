import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';
import { hashPassword } from '../../src/utils/password';

const stamp = Date.now();
const password = 'SuperSecret123';
const tenantNames: string[] = [];
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const MISSING_ID = '00000000-0000-0000-0000-000000000000';

async function registerTenant(label: string) {
  const tenantName = `cov-${label}-${stamp}`;
  const email = `${label}+${stamp}@example.com`;
  tenantNames.push(tenantName);
  const res = await request(app).post('/auth/register').send({ tenantName, email, password });
  return { res, tenantName, email, token: res.body.accessToken as string };
}

async function cleanupTenant(name: string) {
  const tenant = await prisma.tenant.findFirst({ where: { name } });
  if (tenant) {
    await prisma.user.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.role.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }
}

describe('API coverage', () => {
  let admin: Awaited<ReturnType<typeof registerTenant>>;
  let other: Awaited<ReturnType<typeof registerTenant>>;
  let tenantId: string;
  let viewerRoleId: string;
  let editorRoleId: string;
  let foreignRoleId: string;
  let targetUserId: string;

  beforeAll(async () => {
    admin = await registerTenant('admin');
    other = await registerTenant('other');
    tenantId = admin.res.body.tenant.id;

    const viewer = await request(app).post('/roles').set(bearer(admin.token))
      .send({ name: 'viewer', permissionNames: ['users:read'] });
    viewerRoleId = viewer.body.id;
    const editor = await request(app).post('/roles').set(bearer(admin.token))
      .send({ name: 'editor', permissionNames: ['users:read', 'users:write'] });
    editorRoleId = editor.body.id;
    const foreign = await request(app).post('/roles').set(bearer(other.token))
      .send({ name: 'foreign', permissionNames: [] });
    foreignRoleId = foreign.body.id;

    const target = await prisma.user.create({
      data: {
        tenantId,
        email: `target+${stamp}@example.com`,
        passwordHash: await hashPassword(password),
        roleId: viewerRoleId,
      },
    });
    targetUserId = target.id;
  });

  afterAll(async () => {
    for (const name of tenantNames) await cleanupTenant(name);
    await prisma.$disconnect();
  });

  describe('health, validation, auth middleware', () => {
    it('GET /health', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });

    it('returns 400 on invalid register body', async () => {
      const res = await request(app).post('/auth/register').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('rejects a non-Bearer Authorization header', async () => {
      const res = await request(app).get('/users').set('Authorization', 'Basic abc');
      expect(res.status).toBe(401);
    });

    it('rejects a malformed token', async () => {
      const res = await request(app).get('/users').set(bearer('not-a-token'));
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid or expired token');
    });
  });

  describe('auth flows', () => {
    it('rejects login for an unknown email', async () => {
      const res = await request(app).post('/auth/login').send({ email: 'nobody@example.com', password });
      expect(res.status).toBe(401);
    });

    it('rotates refresh tokens and rejects reuse of the old one', async () => {
      const login = await request(app).post('/auth/login').send({ email: admin.email, password });
      const oldRefresh = login.body.refreshToken;

      const rotated = await request(app).post('/auth/refresh').send({ refreshToken: oldRefresh });
      expect(rotated.status).toBe(200);
      expect(rotated.body.refreshToken).not.toBe(oldRefresh);

      const reuse = await request(app).post('/auth/refresh').send({ refreshToken: oldRefresh });
      expect(reuse.status).toBe(401);
    });

    it('rejects a garbage refresh token', async () => {
      const res = await request(app).post('/auth/refresh').send({ refreshToken: 'garbage' });
      expect(res.status).toBe(401);
    });

    it('rejects refresh when the user no longer exists', async () => {
      const temp = await registerTenant('temp');
      await prisma.user.delete({ where: { id: temp.res.body.user.id } });
      const res = await request(app).post('/auth/refresh').send({ refreshToken: temp.res.body.refreshToken });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('User no longer exists');
    });

    it('logout revokes the refresh token', async () => {
      const login = await request(app).post('/auth/login').send({ email: admin.email, password });
      const out = await request(app).post('/auth/logout').set(bearer(login.body.accessToken))
        .send({ refreshToken: login.body.refreshToken });
      expect(out.status).toBe(204);

      const after = await request(app).post('/auth/refresh').send({ refreshToken: login.body.refreshToken });
      expect(after.status).toBe(401);
    });

    it('logout tolerates an invalid refresh token', async () => {
      const out = await request(app).post('/auth/logout').set(bearer(admin.token))
        .send({ refreshToken: 'garbage' });
      expect(out.status).toBe(204);
    });
  });

  describe('tenants', () => {
    it('GET /tenants/me returns the current tenant', async () => {
      const res = await request(app).get('/tenants/me').set(bearer(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.name).toBe(admin.tenantName);
    });
  });

  describe('roles', () => {
    it('lists roles', async () => {
      const res = await request(app).get('/roles').set(bearer(admin.token));
      expect(res.status).toBe(200);
      const names = res.body.map((r: { name: string }) => r.name);
      expect(names).toEqual(expect.arrayContaining(['admin', 'viewer', 'editor']));
    });

    it('creates a custom role', async () => {
      const res = await request(app).post('/roles').set(bearer(admin.token))
        .send({ name: 'support', permissionNames: ['users:read'] });
      expect(res.status).toBe(201);
    });

    it('rejects a duplicate role name', async () => {
      const res = await request(app).post('/roles').set(bearer(admin.token))
        .send({ name: 'viewer', permissionNames: [] });
      expect(res.status).toBe(409);
    });

    it('rejects unknown permission names on create', async () => {
      const res = await request(app).post('/roles').set(bearer(admin.token))
        .send({ name: 'bogus', permissionNames: ['nope:nope'] });
      expect(res.status).toBe(400);
    });

    it('rejects an invalid create body', async () => {
      const res = await request(app).post('/roles').set(bearer(admin.token)).send({});
      expect(res.status).toBe(400);
    });

    it('replaces a role permission set', async () => {
      const res = await request(app).put(`/roles/${editorRoleId}/permissions`).set(bearer(admin.token))
        .send({ permissionNames: ['users:read'] });
      expect(res.status).toBe(200);
      expect(res.body.permissions).toHaveLength(1);
    });

    it('404s for an unknown role', async () => {
      const res = await request(app).put(`/roles/${MISSING_ID}/permissions`).set(bearer(admin.token))
        .send({ permissionNames: [] });
      expect(res.status).toBe(404);
    });

    it("404s for another tenant's role (tenant isolation)", async () => {
      const res = await request(app).put(`/roles/${foreignRoleId}/permissions`).set(bearer(admin.token))
        .send({ permissionNames: [] });
      expect(res.status).toBe(404);
    });

    it('rejects unknown permission names on update', async () => {
      const res = await request(app).put(`/roles/${editorRoleId}/permissions`).set(bearer(admin.token))
        .send({ permissionNames: ['nope:nope'] });
      expect(res.status).toBe(400);
    });
  });

  describe('users', () => {
    it('lists users in the tenant', async () => {
      const res = await request(app).get('/users').set(bearer(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
    });

    it('gets a user by id', async () => {
      const res = await request(app).get(`/users/${targetUserId}`).set(bearer(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.email).toBe(`target+${stamp}@example.com`);
    });

    it('404s for an unknown user', async () => {
      const res = await request(app).get(`/users/${MISSING_ID}`).set(bearer(admin.token));
      expect(res.status).toBe(404);
    });

    it('updates email only', async () => {
      const res = await request(app).patch(`/users/${targetUserId}`).set(bearer(admin.token))
        .send({ email: `renamed+${stamp}@example.com` });
      expect(res.status).toBe(200);
      expect(res.body.email).toBe(`renamed+${stamp}@example.com`);
    });

    it('updates role only', async () => {
      const res = await request(app).patch(`/users/${targetUserId}`).set(bearer(admin.token))
        .send({ roleId: editorRoleId });
      expect(res.status).toBe(200);
      expect(res.body.role.name).toBe('editor');
    });

    it('rejects a role from another tenant', async () => {
      const res = await request(app).patch(`/users/${targetUserId}`).set(bearer(admin.token))
        .send({ roleId: foreignRoleId });
      expect(res.status).toBe(400);
    });

    it('rejects an invalid update body', async () => {
      const res = await request(app).patch(`/users/${targetUserId}`).set(bearer(admin.token))
        .send({ email: 'not-an-email' });
      expect(res.status).toBe(400);
    });

    it('404s when updating an unknown user', async () => {
      const res = await request(app).patch(`/users/${MISSING_ID}`).set(bearer(admin.token))
        .send({ email: 'x@example.com' });
      expect(res.status).toBe(404);
    });

    it('404s when deleting an unknown user', async () => {
      const res = await request(app).delete(`/users/${MISSING_ID}`).set(bearer(admin.token));
      expect(res.status).toBe(404);
    });

    it('deletes a user', async () => {
      const res = await request(app).delete(`/users/${targetUserId}`).set(bearer(admin.token));
      expect(res.status).toBe(204);
      const after = await request(app).get(`/users/${targetUserId}`).set(bearer(admin.token));
      expect(after.status).toBe(404);
    });
  });
});