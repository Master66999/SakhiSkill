import { config, isTavilyConfigured } from '../config.js';
import { buildTavilyCacheKey, cacheGet, cacheSet } from './redis.js';

/**
 * Fetch up-to-date web/documentation grounding context via Tavily Search API.
 * Results are cached in Upstash Redis for 24 hours to minimize latency & credit usage.
 */
export async function searchGroundingContext(query, maxResults = 3) {
  if (!isTavilyConfigured() || !query) {
    return { contextText: '', sources: [], cached: false };
  }

  const cacheKey = buildTavilyCacheKey(query);
  const cached = await cacheGet(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: config.tavilyApiKey,
        query: String(query).slice(0, 300),
        search_depth: 'basic',
        max_results: maxResults,
        include_answer: false,
      }),
    });

    if (!res.ok) {
      console.warn(`[Tavily] HTTP ${res.status}`);
      return { contextText: '', sources: [], cached: false };
    }

    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results.slice(0, maxResults) : [];
    const sources = results.map((r) => ({
      title: String(r.title || 'Reference').slice(0, 120),
      url: String(r.url || ''),
      snippet: String(r.content || '').slice(0, 350),
    }));

    const contextText = sources
      .map((s, idx) => `[${idx + 1}] ${s.title} (${s.url}): ${s.snippet}`)
      .join('\n');

    const payload = { contextText, sources };
    if (sources.length > 0) {
      await cacheSet(cacheKey, payload, 60 * 60 * 24); // 24h cache
    }
    return { ...payload, cached: false };
  } catch (err) {
    console.warn(`[Tavily] Search failed: ${err.message}`);
    return { contextText: '', sources: [], cached: false };
  }
}
