import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(__dirname, 'data');

dotenv.config({ path: path.join(rootDir, '.env') });

fs.mkdirSync(dataDir, { recursive: true });

function loadOrCreateSessionSecret() {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv.length >= 32) return fromEnv;

  const secretFile = path.join(dataDir, '.session_secret');
  if (fs.existsSync(secretFile)) {
    const saved = fs.readFileSync(secretFile, 'utf8').trim();
    if (saved.length >= 32) return saved;
  }

  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

const extraOrigins = [
  ...(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ...(process.env.RENDER_EXTERNAL_URL ? [process.env.RENDER_EXTERNAL_URL.trim()] : []),
];

export const config = {
  port: Number(process.env.PORT) || 3001,
  isProduction: process.env.NODE_ENV === 'production',
  rootDir,
  dataDir,
  sarvamApiKey: (process.env.SARVAM_API_KEY || '').trim(),
  upstashUrl: (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, ''),
  upstashToken: (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim(),
  tavilyApiKey: (process.env.TAVILY_API_KEY || '').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  patramApiKey: (process.env.PATRAM_API_KEY || '').trim(),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  sessionSecret: loadOrCreateSessionSecret(),
  allowedOrigins: new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    ...extraOrigins,
  ]),
  sarvamBaseUrl: 'https://api.sarvam.ai',
  models: {
    curriculum: 'sarvam-105b',
    tutor: 'sarvam-105b-conversations',
    stt: 'saaras:v4',
    tts: 'bulbul:v4-flash',
  },
};

export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', name: 'English', nativeName: 'English', defaultSpeaker: 'ritu_en_edtech' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', defaultSpeaker: 'ishita_hi_edtech' },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', defaultSpeaker: 'ishita_mr_conversational' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', defaultSpeaker: 'gokul_ta_narration' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', defaultSpeaker: 'kavitha_te_conversation' },
  { code: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', defaultSpeaker: 'roopa_bn_conversational' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', defaultSpeaker: 'chaitra_kn_conversation' },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', defaultSpeaker: 'pooja_gu_conversational' },
  { code: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', defaultSpeaker: 'anand_pa_conversation' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', defaultSpeaker: 'shubh_enhi_companion' },
  { code: 'od-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', defaultSpeaker: 'shubh_enhi_companion' },
];

export function isSupportedLanguage(code) {
  return SUPPORTED_LANGUAGES.some((l) => l.code === code);
}

export function getLanguageMeta(code) {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export function isSarvamConfigured() {
  return Boolean(config.sarvamApiKey && config.sarvamApiKey.length > 5);
}

export function isUpstashConfigured() {
  return Boolean(config.upstashUrl && config.upstashToken);
}

export function isTavilyConfigured() {
  return Boolean(config.tavilyApiKey && config.tavilyApiKey.length > 5);
}

export function isGeminiConfigured() {
  return Boolean(config.geminiApiKey && config.geminiApiKey.length > 5);
}

export function isPatramConfigured() {
  return Boolean(config.patramApiKey && config.patramApiKey.length > 5);
}
