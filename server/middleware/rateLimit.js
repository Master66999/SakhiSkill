import { redisRateIncr } from '../services/redis.js';

/**
 * Distributed rate limiter backed by Upstash Redis when configured,
 * with automatic fallback to an in-memory sliding-window Map.
 */
export function createRateLimiter({
  windowMs = 60_000,
  maxPerSession = 15,
  maxPerIp = 25,
  name = 'api',
} = {}) {
  const buckets = new Map();
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.min(windowMs, 60_000));
  cleanupTimer.unref?.();

  function checkMemory(key, limit, now) {
    const existing = buckets.get(key) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);
    if (recent.length >= limit) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    recent.push(now);
    buckets.set(key, recent);
    return { allowed: true, remaining: Math.max(0, limit - recent.length), retryAfterSec: 0 };
  }

  async function checkLimit(key, limit, now) {
    const redisRes = await redisRateIncr(`rl:${key}`, windowSeconds);
    if (redisRes) {
      if (redisRes.count > limit) {
        return { allowed: false, remaining: 0, retryAfterSec: redisRes.ttl };
      }
      return {
        allowed: true,
        remaining: Math.max(0, limit - redisRes.count),
        retryAfterSec: 0,
      };
    }
    return checkMemory(key, limit, now);
  }

  return async function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const ipKey = `${name}:ip:${ip}`;
    const ipResult = await checkLimit(ipKey, maxPerIp, now);

    if (!ipResult.allowed) {
      res.setHeader('Retry-After', String(ipResult.retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxPerIp));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: `Too many requests. Please wait ${ipResult.retryAfterSec}s before trying again.`,
        code: 'RateLimitExceeded',
      });
    }

    if (req.sessionId) {
      const sidKey = `${name}:sid:${req.sessionId}`;
      const sidResult = await checkLimit(sidKey, maxPerSession, now);
      res.setHeader('X-RateLimit-Limit', String(maxPerSession));
      res.setHeader('X-RateLimit-Remaining', String(sidResult.remaining));

      if (!sidResult.allowed) {
        res.setHeader('Retry-After', String(sidResult.retryAfterSec));
        return res.status(429).json({
          error: `Rate limit reached for this action. Please wait ${sidResult.retryAfterSec}s.`,
          code: 'RateLimitExceeded',
        });
      }
    }

    return next();
  };
}
