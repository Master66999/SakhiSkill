import crypto from 'node:crypto';
import { cacheGet, cacheSet } from '../services/redis.js';

const KEY_RE = /^[a-zA-Z0-9_-]{8,128}$/;
const inFlightKeys = new Set();

function buildScopedKey(req, rawKey) {
  const hash = crypto
    .createHash('sha256')
    .update(`${req.sessionId || 'anon'}|${req.method}|${req.baseUrl}${req.path}|${rawKey}`)
    .digest('hex')
    .slice(0, 32);
  return `skillsaathi:idem:v1:${hash}`;
}

/**
 * Optional Idempotency-Key middleware for expensive AI generation endpoints.
 * - If no `Idempotency-Key` header is sent, the request proceeds normally.
 * - If a valid key is sent and a cached 2xx response exists, replays it immediately.
 * - If the same key is currently in flight, returns 409 Conflict.
 */
export function idempotencyMiddleware({ ttlSeconds = 600 } = {}) {
  return async function handleIdempotency(req, res, next) {
    const rawKey = req.get('idempotency-key')?.trim();
    if (!rawKey) return next();

    if (!KEY_RE.test(rawKey)) {
      return res.status(400).json({
        error: 'Idempotency-Key must be 8-128 alphanumeric, dash, or underscore characters.',
        code: 'InvalidIdempotencyKey',
      });
    }

    const scopedKey = buildScopedKey(req, rawKey);

    try {
      const cached = await cacheGet(scopedKey);
      if (cached && typeof cached === 'object' && cached.status && cached.body !== undefined) {
        res.setHeader('X-Idempotency-Replayed', 'true');
        return res.status(cached.status).json(cached.body);
      }
    } catch {
      // Proceed if cache lookup fails
    }

    if (inFlightKeys.has(scopedKey)) {
      return res.status(409).json({
        error: 'A request with this Idempotency-Key is already in progress.',
        code: 'IdempotencyInFlight',
      });
    }

    inFlightKeys.add(scopedKey);
    let cleaned = false;
    const cleanup = () => {
      if (!cleaned) {
        cleaned = true;
        inFlightKeys.delete(scopedKey);
      }
    };

    res.on('close', cleanup);
    res.on('finish', cleanup);

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cacheSet(scopedKey, { status: res.statusCode, body }, ttlSeconds).catch(() => {});
      }
      return originalJson(body);
    };

    return next();
  };
}
