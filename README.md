# IAM SaaS Backend

Multi-tenant IAM-style backend: JWT auth (access + revocable refresh tokens), per-tenant custom roles with a permission join table (not hardcoded role strings), Redis-cached RBAC checks, and Redis-backed distributed rate limiting.

## Architecture

```
Client → Express
           ├─ globalLimiter (Redis-backed, per-tenant/IP)
           ├─ /auth    → register / login / refresh / logout
           ├─ /users   → authenticate → requirePermission → controller → service → Prisma
           ├─ /roles   → authenticate → requirePermission → controller → service → Prisma
           └─ /tenants → authenticate → requirePermission → controller → service → Prisma

Postgres: Tenant → User → Role → RolePermission → Permission
Redis: refresh:{userId}:{tokenId} (revocable sessions), role:{roleId}:permissions (5min cache)
```

## Design decisions

- **Permission join table over hardcoded roles**: `Role` is per-tenant and freely composable from a shared `Permission` catalog via `RolePermission`. Adding a new permission or a tenant-specific role never touches code.
- **Redis-cached RBAC**: every protected request would otherwise hit Postgres for a role→permission lookup. Cached 5 min in Redis, invalidated explicitly when a role's permissions change.
- **Refresh token rotation via Redis**: refresh JWTs are only valid if their `tokenId` still exists in Redis. Login issues one, refresh deletes-then-reissues (rotation), logout deletes it — so tokens are revocable, unlike a stateless JWT.
- **Redis-backed rate limiting**: `express-rate-limit`'s default in-memory store doesn't share state across instances; horizontal scaling would let each instance re-grant the same quota. The Redis store fixes that.

## Setup

```bash
cp .env.example .env
npm install
docker-compose up -d postgres redis   # or `docker-compose up` for the whole app
npx prisma migrate dev --name init
npx ts-node prisma/seed.ts            # seeds the permission catalog
npm run dev
```

API docs: `http://localhost:3000/api-docs`

## Testing

```bash
npm test          # unit + integration, requires a running/migrated test Postgres + Redis
```

- `tests/unit/` — services and middleware in isolation, Prisma/Redis mocked.
- `tests/integration/` — Supertest against the real app, covering register/login and RBAC enforcement (viewer role blocked from write/delete routes it lacks permissions for).
- 52 unit + integration tests with 100% statement/branch coverage on application code (config bootstrap and server entrypoint excluded). Integration tests run against real Postgres and Redis and cover tenant isolation, refresh-token rotation/revocation, and RBAC enforcement.

## One-command run

```bash
docker-compose up
```
