import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config, isSarvamConfigured } from './config.js';
import { sessionMiddleware } from './middleware/session.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import apiRouter from './routes/api.js';
import { closeDb } from './db/store.js';

const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Request ID correlation + structured API access logging
  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id');
    const requestId =
      incomingId && REQUEST_ID_RE.test(incomingId) ? incomingId : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const start = process.hrtime.bigint();
    res.on('finish', () => {
      if (!req.originalUrl.startsWith('/api')) return;
      if (req.originalUrl === '/api/health/live') return;
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      console.log(
        JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
          type: 'http_request',
          requestId,
          method: req.method,
          path: req.originalUrl.split('?')[0],
          status: res.statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
        })
      );
    });
    next();
  });

  // Defensive security headers including CSP
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    res.setHeader('Content-Security-Policy', CSP_DIRECTIVES);
    next();
  });

  // Strict origin-checked CORS
  app.use((req, res, next) => {
    const host = req.get('host');
    const sameOriginHttp = host ? `http://${host}` : '';
    const sameOriginHttps = host ? `https://${host}` : '';

    return cors({
      credentials: true,
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (
          config.allowedOrigins.has(origin) ||
          origin === sameOriginHttp ||
          origin === sameOriginHttps
        ) {
          return callback(null, true);
        }
        const err = new Error('Origin not allowed by CORS');
        err.status = 403;
        err.name = 'CorsForbidden';
        return callback(err);
      },
    })(req, res, next);
  });

  app.use(express.json({ limit: '100kb' }));

  // General API rate limit + signed HttpOnly session cookie
  const generalApiLimiter = createRateLimiter({
    windowMs: 60_000,
    maxPerSession: 120,
    maxPerIp: 180,
    name: 'general',
  });

  app.use('/api', generalApiLimiter, sessionMiddleware, apiRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NotFound' });
  });

  const distDir = path.join(config.rootDir, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');

  if (fs.existsSync(distIndexPath)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    console.warn(
      `[Startup Warning] Frontend build not found at ${distIndexPath}. Run "npm run build" before starting the server.`
    );
    app.get('*', (_req, res) => {
      res
        .status(503)
        .type('text/plain')
        .send('Frontend build (dist/index.html) is missing. Run "npm run build" and restart.');
    });
  }

  // Sanitized global error handler (handles CORS, oversized JSON, malformed JSON, etc.)
  app.use((err, req, res, _next) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        error: 'Request payload is too large.',
        code: 'PayloadTooLarge',
        requestId: req.requestId,
      });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: 'Invalid JSON request body.',
        code: 'BadRequest',
        requestId: req.requestId,
      });
    }
    if (err?.name === 'CorsForbidden') {
      return res.status(403).json({
        error: 'Origin not allowed.',
        code: 'CorsForbidden',
        requestId: req.requestId,
      });
    }
    const status = err?.status && err.status < 500 ? err.status : 500;
    return res.status(status).json({
      error: status < 500 ? err.message : 'An unexpected server error occurred.',
      code: status < 500 ? err.name || 'BadRequest' : 'InternalError',
      requestId: req.requestId,
    });
  });

  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `SkillSaathi API listening on http://0.0.0.0:${config.port} (Sarvam mode: ${
        isSarvamConfigured() ? 'LIVE' : 'DEMO — set SARVAM_API_KEY in .env'
      })`
    );
  });

  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(JSON.stringify({ level: 'info', type: 'shutdown_start', signal }));

    const forceTimer = setTimeout(() => {
      console.error(JSON.stringify({ level: 'error', type: 'shutdown_forced' }));
      closeDb();
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();

    server.close(() => {
      closeDb();
      console.log(JSON.stringify({ level: 'info', type: 'shutdown_complete' }));
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
