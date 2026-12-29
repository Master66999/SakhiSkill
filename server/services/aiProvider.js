import {
  config,
  isGeminiConfigured,
  isPatramConfigured,
  isSarvamConfigured,
} from '../config.js';
import { extractJson, generateChatCompletion } from './sarvam.js';
import { CircuitBreaker, withRetry } from './resilience.js';
import { recordAiCall } from './metrics.js';

const providerBreakers = {
  sarvam: new CircuitBreaker({ name: 'sarvam', failureThreshold: 3, resetTimeoutMs: 30_000 }),
  gemini: new CircuitBreaker({ name: 'gemini', failureThreshold: 3, resetTimeoutMs: 30_000 }),
  patram: new CircuitBreaker({ name: 'patram', failureThreshold: 3, resetTimeoutMs: 30_000 }),
};

export function getProviderBreakerSnapshots() {
  return Object.values(providerBreakers).map((b) => b.getSnapshot());
}

export function isAnyLlmConfigured() {
  return isSarvamConfigured() || isGeminiConfigured() || isPatramConfigured();
}

async function callGeminiText({ messages, temperature = 0.45, maxTokens = 2600 }) {
  const systemMsg = messages.find((m) => m.role === 'system')?.content || '';
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };
  if (systemMsg) {
    body.systemInstruction = { parts: [{ text: systemMsg }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    config.geminiApiKey
  )}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini API failed (${res.status})`);
  }
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) throw new Error('Gemini returned empty text');
  return { content: text, model: 'gemini-2.5-flash' };
}

async function callPatramText({ messages, temperature = 0.45, maxTokens = 2200 }) {
  const baseUrl = (process.env.PATRAM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.PATRAM_MODEL || 'patram-1.5';
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.patramApiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Patram API failed (${res.status})`);
  }
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Patram API returned empty content');
  return { content, model };
}

/**
 * Compresses older tutor turns into a compact rolling summary while preserving
 * the most recent `maxRecent` messages verbatim to cut input token usage.
 */
export function compressTutorHistory(history = [], maxRecent = 4) {
  if (!Array.isArray(history) || history.length <= maxRecent) {
    return (history || []).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));
  }

  const older = history.slice(0, history.length - maxRecent);
  const recent = history.slice(history.length - maxRecent);
  const summaryLines = older.map((m) => {
    const who = m.role === 'assistant' ? 'Tutor' : 'Learner';
    const snippet = String(m.content || '').replace(/\s+/g, ' ').trim().slice(0, 110);
    return `${who}: ${snippet}`;
  });

  return [
    {
      role: 'system',
      content: `[Earlier conversation summary — ${older.length} turns]: ${summaryLines.join(' | ')}`,
    },
    ...recent.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
  ];
}

/**
 * Generates text using smart model tiering:
 * - tier 'heavy' (default): Sarvam -> Gemini -> Patram
 * - tier 'fast': Gemini 2.5 Flash (when configured) -> Sarvam -> Patram
 */
export async function generateTextWithFallback({
  messages,
  sarvamModel = config.models.curriculum,
  temperature = 0.45,
  maxTokens = 2600,
  tier = 'heavy',
}) {
  const errors = [];

  const trySarvam = async () => {
    if (!isSarvamConfigured()) return null;
    try {
      const res = await providerBreakers.sarvam.execute(() =>
        withRetry(
          () =>
            generateChatCompletion({
              messages,
              model: sarvamModel,
              temperature,
              maxTokens,
            }),
          { maxAttempts: 2, baseDelayMs: 300 }
        )
      );
      recordAiCall('sarvam', { ok: true, usage: res.usage });
      return res;
    } catch (err) {
      recordAiCall('sarvam', { ok: false });
      errors.push(`Sarvam: ${err.message}`);
      return null;
    }
  };

  const tryGemini = async () => {
    if (!isGeminiConfigured()) return null;
    try {
      const res = await providerBreakers.gemini.execute(() =>
        withRetry(() => callGeminiText({ messages, temperature, maxTokens }), {
          maxAttempts: 2,
          baseDelayMs: 300,
        })
      );
      recordAiCall('gemini', { ok: true });
      return res;
    } catch (err) {
      recordAiCall('gemini', { ok: false });
      errors.push(`Gemini: ${err.message}`);
      return null;
    }
  };

  const tryPatram = async () => {
    if (!isPatramConfigured()) return null;
    try {
      const res = await providerBreakers.patram.execute(() =>
        withRetry(() => callPatramText({ messages, temperature, maxTokens }), {
          maxAttempts: 2,
          baseDelayMs: 300,
        })
      );
      recordAiCall('patram', { ok: true });
      return res;
    } catch (err) {
      recordAiCall('patram', { ok: false });
      errors.push(`Patram: ${err.message}`);
      return null;
    }
  };

  const order = tier === 'fast' ? [tryGemini, trySarvam, tryPatram] : [trySarvam, tryGemini, tryPatram];
  for (const attempt of order) {
    const res = await attempt();
    if (res) return res;
  }

  const err = new Error(
    errors.length ? `All AI providers failed (${errors.join('; ')})` : 'No AI provider configured'
  );
  err.status = errors.length ? 502 : 503;
  throw err;
}

/**
 * Generates structured JSON with 1 automatic JSON-repair retry if the model output isn't valid JSON.
 */
export async function generateStructuredJson({
  messages,
  sarvamModel = config.models.curriculum,
  temperature = 0.4,
  maxTokens = 2400,
  tier = 'heavy',
}) {
  const first = await generateTextWithFallback({
    messages,
    sarvamModel,
    temperature,
    maxTokens,
    tier,
  });

  try {
    return { data: extractJson(first.content), model: first.model };
  } catch {
    const repair = await generateTextWithFallback({
      messages: [
        {
          role: 'system',
          content: 'You are a strict JSON formatter. Fix the following text into valid JSON only. No markdown.',
        },
        { role: 'user', content: first.content },
      ],
      sarvamModel,
      temperature: 0.1,
      maxTokens,
      tier: 'fast',
    });
    return { data: extractJson(repair.content), model: repair.model };
  }
}

/**
 * Stream SSE text chunks from Sarvam (or Gemini fallback) to an Express response.
 */
export async function streamTutorText({ messages, onToken }) {
  if (isSarvamConfigured()) {
    const res = await fetch(`${config.sarvamBaseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': config.sarvamApiKey,
      },
      body: JSON.stringify({
        model: config.models.tutor,
        messages,
        temperature: 0.6,
        max_tokens: 900,
        stream: true,
      }),
    });

    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (delta) {
              fullText += delta;
              onToken(delta);
            }
          } catch {
            // Ignore partial/malformed SSE chunk
          }
        }
      }
      if (fullText) return { content: fullText, model: config.models.tutor };
    }
  }

  // Fallback to non-streaming call and emit in small chunks for smooth UX
  const result = await generateTextWithFallback({
    messages,
    sarvamModel: config.models.tutor,
    temperature: 0.6,
    maxTokens: 900,
  });
  const words = result.content.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 4) {
    onToken(words.slice(i, i + 4).join(''));
  }
  return result;
}

/**
 * Multimodal "Snap & Learn" image analysis using Google Gemini Vision.
 */
export async function analyzeImageWithGemini({
  imageBase64,
  mimeType = 'image/jpeg',
  question = 'Explain what is in this image and give me helpful feedback.',
  skill = 'General',
  languageName = 'English',
}) {
  if (!isGeminiConfigured()) {
    const err = new Error('GEMINI_API_KEY is required for Snap & Learn image analysis.');
    err.status = 503;
    throw err;
  }

  const prompt = `You are SkillSaathi, a warm personal tutor for ${skill}.
A learner uploaded this image (handwritten notes, code screenshot, diagram, or exercise) with the question: "${question}".
Respond in ${languageName}:
1) Briefly describe what you see in the image.
2) Point out what they did well or what the core concept is.
3) Give clear step-by-step guidance or corrections.
Keep it concise, encouraging, and practical.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    config.geminiApiKey
  )}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.4, maxOutputTokens: 900 },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini Vision failed (${res.status})`);
  }

  const feedback = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!feedback) throw new Error('Gemini Vision returned an empty response');
  return { feedback, model: 'gemini-2.5-flash' };
}
