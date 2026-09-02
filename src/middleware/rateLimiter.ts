import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis';
import { AuthedRequest } from './auth';

// Redis-backed so limits hold across multiple app instances (in-memory store does not).
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args: string[]) => (redis.call as any)(...args),
  }),
  keyGenerator: (req: AuthedRequest) => req.user?.tenantId || req.ip || 'anonymous',
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args: string[]) => (redis.call as any)(...args),
  }),
  message: { error: 'Too many auth attempts, try again later.' },
});
