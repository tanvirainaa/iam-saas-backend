import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis';
import { AuthedRequest } from './auth';
import { rateLimitKey, authLimit, globalLimit } from '../utils/rateLimitHelpers';

export const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: globalLimit(process.env.NODE_ENV),
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    prefix: 'rl:global:',
    sendCommand: (...args: string[]) => (redis.call as any)(...args),
  }),
  keyGenerator: (req: AuthedRequest) => rateLimitKey(req),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: authLimit(process.env.NODE_ENV),
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    prefix: 'rl:auth:',
    sendCommand: (...args: string[]) => (redis.call as any)(...args),
  }),
  message: { error: 'Too many auth attempts, try again later.' },
});