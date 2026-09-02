import { PrismaClient } from '@prisma/client';

// Single shared instance to avoid exhausting DB connections in dev (ts-node-dev hot reload).
export const prisma = new PrismaClient();
