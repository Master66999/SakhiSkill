export class CircuitOpenError extends Error {
  constructor(name, nextRetryAt) {
    super(`Circuit breaker '${name}' is OPEN`);
    this.name = 'CircuitOpenError';
    this.status = 503;
    this.nextRetryAt = nextRetryAt;
  }
}

/**
 * Simple, deterministic circuit breaker for external AI/API dependencies.
 */
export class CircuitBreaker {
  constructor({ name, failureThreshold = 3, resetTimeoutMs = 30_000 } = {}) {
    this.name = name || 'external';
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.state = 'CLOSED';
    this.failures = 0;
    this.openedAt = null;
    this.totalTrips = 0;
    this.halfOpenInFlight = false;
  }

  canAttempt() {
    if (this.state === 'CLOSED') return true;
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        this.halfOpenInFlight = false;
        return true;
      }
      return false;
    }
    // HALF_OPEN: allow one probe at a time
    return !this.halfOpenInFlight;
  }

  recordSuccess() {
    this.state = 'CLOSED';
    this.failures = 0;
    this.openedAt = null;
    this.halfOpenInFlight = false;
  }

  recordFailure() {
    this.halfOpenInFlight = false;
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
      this.totalTrips += 1;
    }
  }

  async execute(fn) {
    if (!this.canAttempt()) {
      const nextRetryAt = this.openedAt ? new Date(this.openedAt + this.resetTimeoutMs).toISOString() : null;
      throw new CircuitOpenError(this.name, nextRetryAt);
    }

    if (this.state === 'HALF_OPEN') {
      this.halfOpenInFlight = true;
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      // Only trip the breaker on server/network/rate-limit errors, not 4xx bad-request bugs
      const status = Number(err?.status || 0);
      if (status === 0 || status === 429 || status >= 500) {
        this.recordFailure();
      } else if (this.state === 'HALF_OPEN') {
        this.halfOpenInFlight = false;
      }
      throw err;
    }
  }

  getSnapshot() {
    // Reflect automatic transition to HALF_OPEN if reset window has elapsed
    let effectiveState = this.state;
    if (this.state === 'OPEN' && this.openedAt && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      effectiveState = 'HALF_OPEN';
    }
    return {
      name: this.name,
      state: effectiveState,
      failures: this.failures,
      totalTrips: this.totalTrips,
      nextRetryAt:
        effectiveState === 'OPEN' && this.openedAt
          ? new Date(this.openedAt + this.resetTimeoutMs).toISOString()
          : null,
    };
  }
}

function isTransientError(err) {
  if (!err || err instanceof CircuitOpenError) return false;
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return true;
  const status = Number(err.status || 0);
  if (status === 429 || status >= 500) return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('temporarily') ||
    msg.includes('rate limit')
  );
}

/**
 * Retry transient async failures with exponential backoff and full jitter.
 */
export async function withRetry(fn, { maxAttempts = 2, baseDelayMs = 250, maxDelayMs = 2000 } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts || !isTransientError(err)) {
        throw err;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * exp);
      await new Promise((resolve) => setTimeout(resolve, Math.max(50, jitter)));
    }
  }
  throw lastErr;
}

const inFlightRequests = new Map();

/**
 * Deduplicate concurrent identical async work (singleflight pattern).
 */
export function coalesceInFlight(key, fn) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(fn)
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}
