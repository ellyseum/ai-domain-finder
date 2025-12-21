import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { getRedisClient } from '../lib/redis.js';
import { Request, Response } from 'express';
import { logger } from '../lib/logger.js';

// Key generator that uses user ID for authenticated requests
const keyGenerator = (req: Request): string => {
  const userId = (req.user as { id?: string } | undefined)?.id;
  if (userId) {
    return `user:${userId}`;
  }
  // Fall back to IP for unauthenticated requests
  return req.ip || req.socket.remoteAddress || 'unknown';
};

// Create Redis store for rate limiting
const createRedisStore = (prefix: string) => {
  try {
    const redis = getRedisClient();
    return new RedisStore({
      // @ts-expect-error - Redis client types don't perfectly match
      sendCommand: (...args: string[]) => redis.call(...args),
      prefix: `ratelimit:${prefix}:`,
    });
  } catch {
    logger.warn('Redis not available, using memory store for rate limiting');
    return undefined;
  }
};

// Standard error handler
const standardHandler = (req: Request, res: Response) => {
  logger.warn(
    { ip: req.ip, path: req.path, userId: (req.user as { id?: string })?.id },
    'Rate limit exceeded'
  );
  res.status(429).json({
    error: 'Too many requests',
    message: 'Please try again later',
    retryAfter: res.getHeader('Retry-After'),
  });
};

// General API limiter: 100 requests per 15 minutes
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
  store: createRedisStore('general'),
  handler: standardHandler,
  skip: (req) => req.path === '/health',
});

// Auth limiter: 50 requests per 15 minutes (more lenient for OAuth flow)
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
  store: createRedisStore('auth'),
  handler: standardHandler,
  message: {
    error: 'Too many login attempts',
    message: 'Please try again in 15 minutes',
  },
});

// Job creation limiter: 10 jobs per hour
export const jobCreationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
  store: createRedisStore('job'),
  handler: standardHandler,
  message: {
    error: 'Job creation limit reached',
    message: 'You can create up to 10 jobs per hour',
  },
});

// LLM limiter: 20 requests per hour (for expensive AI operations)
export const llmLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
  store: createRedisStore('llm'),
  handler: standardHandler,
  message: {
    error: 'AI request limit reached',
    message: 'You can make up to 20 AI requests per hour',
  },
});
