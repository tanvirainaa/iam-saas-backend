import { prisma } from '../src/config/db';
import { redis } from '../src/config/redis';

const N = 1000;

function stats(label: string, times: number[]) {
  const s = [...times].sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  console.log(`${label}: avg ${avg.toFixed(2)} ms | p95 ${s[Math.floor(s.length * 0.95)].toFixed(2)} ms | p99 ${s[Math.floor(s.length * 0.99)].toFixed(2)} ms`);
}

async function main() {
  const role = await prisma.role.findFirst({ where: { permissions: { some: {} } } });
  if (!role) throw new Error('No role with permissions found. Register a tenant first.');

  const key = `bench:role:${role.id}:permissions`;
  const dbTimes: number[] = [];
  const cacheTimes: number[] = [];

  for (let i = 0; i < N; i++) {
    const t = performance.now();
    const rp = await prisma.rolePermission.findMany({ where: { roleId: role.id }, include: { permission: true } });
    const names = rp.map((x) => x.permission.name);
    dbTimes.push(performance.now() - t);
    if (i === 0) await redis.set(key, JSON.stringify(names), 'EX', 60);
  }

  for (let i = 0; i < N; i++) {
    const t = performance.now();
    JSON.parse((await redis.get(key))!);
    cacheTimes.push(performance.now() - t);
  }

  stats('Postgres lookup (cache miss)', dbTimes);
  stats('Redis lookup (cache hit)   ', cacheTimes);

  await redis.del(key);
  await prisma.$disconnect();
  redis.disconnect();
}

main();