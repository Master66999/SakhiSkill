import crypto from 'node:crypto';
import { config } from '../config.js';

const COOKIE_NAME = 'skillsaathi_sid';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function signSessionId(sessionId) {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(sessionId)
    .digest('base64url');
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [sessionId, sig] = parts;
  if (!UUID_V4_RE.test(sessionId) || !sig) return null;

  const expectedSig = signSessionId(sessionId);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;

  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  return sessionId;
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

/**
 * Ensures every visitor has an isolated, HMAC-signed HttpOnly session cookie.
 * Never trusts client-supplied session IDs in query/body/headers.
 */
export function sessionMiddleware(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const existingSid = verifyToken(cookies[COOKIE_NAME]);

  if (existingSid) {
    req.sessionId = existingSid;
    req.hasExistingSession = true;
    return next();
  }

  const newSid = crypto.randomUUID();
  const signed = `${newSid}.${signSessionId(newSid)}`;
  req.sessionId = newSid;
  req.hasExistingSession = false;

  res.cookie(COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS * 1000,
  });

  return next();
}
