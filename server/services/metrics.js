const startedAt = Date.now();

const state = {
  cache: {
    hits: 0,
    misses: 0,
    sets: 0,
  },
  ai: {
    calls: 0,
    successes: 0,
    failures: 0,
    promptTokens: 0,
    completionTokens: 0,
    byProvider: {
      sarvam: { calls: 0, successes: 0, failures: 0 },
      gemini: { calls: 0, successes: 0, failures: 0 },
      patram: { calls: 0, successes: 0, failures: 0 },
    },
  },
  voice: {
    ttsCalls: 0,
    ttsChars: 0,
    sttCalls: 0,
    sttBytes: 0,
  },
};

export function recordCacheHit() {
  state.cache.hits += 1;
}

export function recordCacheMiss() {
  state.cache.misses += 1;
}

export function recordCacheSet() {
  state.cache.sets += 1;
}

export function recordAiCall(provider, { ok, usage } = {}) {
  state.ai.calls += 1;
  const bucket = state.ai.byProvider[provider];
  if (bucket) bucket.calls += 1;

  if (ok) {
    state.ai.successes += 1;
    if (bucket) bucket.successes += 1;
    if (usage) {
      state.ai.promptTokens += Number(usage.prompt_tokens || 0);
      state.ai.completionTokens += Number(usage.completion_tokens || 0);
    }
  } else {
    state.ai.failures += 1;
    if (bucket) bucket.failures += 1;
  }
}

export function recordTtsUsage(chars) {
  state.voice.ttsCalls += 1;
  state.voice.ttsChars += Number(chars || 0);
}

export function recordSttUsage(bytes) {
  state.voice.sttCalls += 1;
  state.voice.sttBytes += Number(bytes || 0);
}

export function getMetricsSnapshot({ circuitBreakers = [] } = {}) {
  const totalCacheReads = state.cache.hits + state.cache.misses;
  const hitRate = totalCacheReads > 0 ? Math.round((state.cache.hits / totalCacheReads) * 1000) / 10 : 0;
  const mem = process.memoryUsage();

  return {
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    memoryMb: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    },
    cache: {
      ...state.cache,
      hitRatePercent: hitRate,
    },
    ai: {
      ...state.ai,
      totalTokens: state.ai.promptTokens + state.ai.completionTokens,
    },
    voice: { ...state.voice },
    circuitBreakers,
    timestamp: new Date().toISOString(),
  };
}
