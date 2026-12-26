import { config, getLanguageMeta, isSarvamConfigured } from '../config.js';

export class SarvamConfigError extends Error {
  constructor(message = 'SARVAM_API_KEY is not configured') {
    super(message);
    this.name = 'SarvamConfigError';
    this.status = 503;
  }
}

export class SarvamApiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'SarvamApiError';
    this.status = status;
  }
}

function requireKey() {
  if (!isSarvamConfigured()) {
    throw new SarvamConfigError();
  }
  return config.sarvamApiKey;
}

/**
 * Call Sarvam LLM Chat Completions API (v1/chat/completions).
 * Uses `sarvam-105b` for structured generation and `sarvam-105b-conversations` for tutoring.
 */
export async function generateChatCompletion({
  messages,
  model = config.models.curriculum,
  temperature = 0.5,
  maxTokens = 2600,
  reasoningEffort = model === 'sarvam-105b' ? null : undefined,
}) {
  const apiKey = requireKey();

  const body = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  if (reasoningEffort !== undefined) {
    body.reasoning_effort = reasoningEffort;
  }

  const response = await fetch(`${config.sarvamBaseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Sarvam Chat API failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    throw new SarvamApiError('Sarvam Chat API returned an empty response', 502, payload);
  }

  return {
    content,
    model: payload.model || model,
    usage: payload.usage || null,
  };
}

/**
 * Parse JSON reliably from LLM output (handles markdown code fences or leading/trailing text).
 */
export function extractJson(rawText) {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new SarvamApiError('Could not parse structured JSON from Sarvam LLM output', 502);
  }
}

/**
 * Call Saaras Speech-to-Text API (`POST /speech-to-text`, model `saaras:v4`).
 */
export async function transcribeAudio({
  buffer,
  mimetype = 'audio/webm',
  filename = 'question.webm',
  languageCode = 'unknown',
  mode = 'transcribe',
}) {
  const apiKey = requireKey();

  const form = new FormData();
  const blob = new Blob([buffer], { type: mimetype || 'audio/webm' });
  form.append('file', blob, filename || 'question.webm');
  form.append('model', config.models.stt);
  form.append('mode', mode);
  if (languageCode) {
    form.append('language_code', languageCode);
  }

  const response = await fetch(`${config.sarvamBaseUrl}/speech-to-text`, {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
    },
    body: form,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Saaras STT failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  return {
    transcript: payload.transcript || '',
    languageCode: payload.language_code || languageCode,
    requestId: payload.request_id || null,
  };
}

/**
 * Prepare text under Bulbul's 2,500-character limit without cutting mid-sentence where possible.
 */
function prepareTtsText(text, maxChars = 2400) {
  const clean = String(text || '')
    .replace(/```[\s\S]*?```/g, ' Code example shown on screen. ')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('। '), slice.lastIndexOf('? '));
  return lastBreak > maxChars * 0.5 ? slice.slice(0, lastBreak + 1) : slice;
}

/**
 * Call Bulbul Text-to-Speech API (`POST /text-to-speech`, model `bulbul:v4-flash`).
 */
export async function synthesizeSpeech({
  text,
  languageCode = 'en-IN',
  speaker,
  pace = 1.0,
}) {
  const apiKey = requireKey();
  const langMeta = getLanguageMeta(languageCode);
  const safeText = prepareTtsText(text);

  if (!safeText) {
    throw new SarvamApiError('Text for speech synthesis is empty', 400);
  }

  const chosenSpeaker = speaker || langMeta.defaultSpeaker;
  const safePace = Math.min(2.0, Math.max(0.5, Number(pace) || 1.0));

  const response = await fetch(`${config.sarvamBaseUrl}/text-to-speech`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      text: safeText,
      language_code: langMeta.code,
      model: config.models.tts,
      speaker: chosenSpeaker,
      pace: safePace,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Bulbul TTS failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  const audioBase64 = payload?.audios?.[0];
  if (!audioBase64) {
    throw new SarvamApiError('Bulbul TTS returned no audio data', 502, payload);
  }

  return {
    audioBase64,
    mimeType: 'audio/wav',
    speaker: chosenSpeaker,
    languageCode: langMeta.code,
    model: config.models.tts,
    requestId: payload.request_id || null,
  };
}
