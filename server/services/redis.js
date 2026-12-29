import crypto from 'node:crypto';
import { config, isUpstashConfigured } from '../config.js';
import { recordCacheHit, recordCacheMiss, recordCacheSet } from './metrics.js';

const memoryCache = new Map();

function hashKey(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex').slice(0, 24);
}

async function upstashCommand(args) {
  if (!isUpstashConfigured()) return null;
  const res = await fetch(config.upstashUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(2500),
    headers: {
      Authorization: `Bearer ${config.upstashToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    throw new Error(`Upstash REST error (${res.status})`);
  }
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function upstashPipeline(commands) {
  if (!isUpstashConfigured()) return null;
  const res = await fetch(`${config.upstashUrl}/pipeline`, {
    method: 'POST',
    signal: AbortSignal.timeout(2500),
    headers: {
      Authorization: `Bearer ${config.upstashToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) {
    throw new Error(`Upstash pipeline error (${res.status})`);
  }
  return res.json();
}

export async function cacheGet(key) {
  try {
    if (isUpstashConfigured()) {
      const raw = await upstashCommand(['GET', key]);
      if (raw) {
        recordCacheHit();
        return JSON.parse(raw);
      }
      recordCacheMiss();
      return null;
    }
  } catch (err) {
    console.warn(`[Redis cacheGet fallback] ${err.message}`);
  }
  const entry = memoryCache.get(key);
  if (!entry) {
    recordCacheMiss();
    return null;
  }
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    recordCacheMiss();
    return null;
  }
  recordCacheHit();
  return entry.value;
}

export async function cacheSet(key, value, ttlSeconds = 3600) {
  recordCacheSet();
  try {
    if (isUpstashConfigured()) {
      await upstashCommand(['SET', key, JSON.stringify(value), 'EX', String(ttlSeconds)]);
      return true;
    }
  } catch (err) {
    console.warn(`[Redis cacheSet fallback] ${err.message}`);
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  return true;
}

/**
 * Atomic fixed-window counter in Upstash Redis for distributed rate limiting.
 * Returns { count, ttl } or null if Redis is unavailable.
 */
export async function redisRateIncr(key, windowSeconds) {
  if (!isUpstashConfigured()) return null;
  try {
    const results = await upstashPipeline([
      ['INCR', key],
      ['TTL', key],
    ]);
    const count = Number(results?.[0]?.result || 0);
    let ttl = Number(results?.[1]?.result ?? -1);
    if (ttl < 0) {
      await upstashCommand(['EXPIRE', key, String(windowSeconds)]);
      ttl = windowSeconds;
    }
    return { count, ttl: Math.max(1, ttl) };
  } catch (err) {
    console.warn(`[Redis rateLimit fallback] ${err.message}`);
    return null;
  }
}

export function buildLessonCacheKey({ skill, level, language, lessonTitle }) {
  const norm = [skill, level, language, lessonTitle]
    .map((s) => String(s || '').trim().toLowerCase())
    .join('|');
  return `skillsaathi:lesson:v1:${hashKey(norm)}`;
}

export function buildTtsCacheKey({ text, languageCode, speaker, pace }) {
  const norm = `${languageCode}|${speaker || 'default'}|${Number(pace || 1).toFixed(2)}|${text}`;
  return `skillsaathi:tts:v1:${hashKey(norm)}`;
}

export function buildTavilyCacheKey(query) {
  return `skillsaathi:tavily:v1:${hashKey(String(query || '').trim().toLowerCase())}`;
}

export function buildQuizCacheKey({ skill, level, language, lessonTitle, questionCount }) {
  const norm = [skill, level, language, lessonTitle || 'course', questionCount || 5]
    .map((s) => String(s || '').trim().toLowerCase())
    .join('|');
  return `skillsaathi:quiz:v1:${hashKey(norm)}`;
}

export function buildInterviewCacheKey({ roleTitle, difficulty, language, questionCount }) {
  const norm = [roleTitle, difficulty, language, questionCount || 3]
    .map((s) => String(s || '').trim().toLowerCase())
    .join('|');
  return `skillsaathi:interview:v1:${hashKey(norm)}`;
}

/**
 * Check Upstash Redis connectivity for readiness probes.
 */
export async function checkRedisHealth() {
  if (!isUpstashConfigured()) {
    return { ok: true, configured: false, mode: 'memory' };
  }
  try {
    const pong = await upstashCommand(['PING']);
    return { ok: pong === 'PONG' || Boolean(pong), configured: true, mode: 'upstash' };
  } catch (err) {
    return { ok: false, configured: true, mode: 'upstash', error: err.message };
  }
}
