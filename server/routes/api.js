import vm from 'node:vm';
import express from 'express';
import multer from 'multer';
import { getProblemById, listProblems } from '../services/codingBank.js';
import {
  APTITUDE_CATEGORIES,
  APTITUDE_QUESTIONS,
  APTITUDE_SETS,
  getAptitudeQuestions,
  gradeAptitudeAttempt,
} from '../services/aptitudeBank.js';
import {
  config,
  getLanguageMeta,
  isGeminiConfigured,
  isSarvamConfigured,
  isSupportedLanguage,
  isTavilyConfigured,
  isUpstashConfigured,
  SUPPORTED_LANGUAGES,
} from '../config.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { idempotencyMiddleware } from '../middleware/idempotency.js';
import { clearAuthCookie, setAuthCookie } from '../middleware/session.js';
import {
  SarvamApiError,
  synthesizeSpeech,
  transcribeAudio,
} from '../services/sarvam.js';
import {
  analyzeImageWithGemini,
  compressTutorHistory,
  generateStructuredJson,
  generateTextWithFallback,
  getProviderBreakerSnapshots,
  isAnyLlmConfigured,
  streamTutorText,
} from '../services/aiProvider.js';
import { getMetricsSnapshot, recordSttUsage, recordTtsUsage } from '../services/metrics.js';
import {
  buildInterviewCacheKey,
  buildLessonCacheKey,
  buildQuizCacheKey,
  buildTtsCacheKey,
  cacheGet,
  cacheSet,
  checkRedisHealth,
} from '../services/redis.js';
import { searchGroundingContext } from '../services/tavily.js';
import { buildReferenceLinks, mergeReferenceSources } from '../services/referenceLinks.js';
import { coalesceInFlight } from '../services/resilience.js';
import { isSupabaseConfigured } from '../db/supabaseStore.js';
import {
  buildDemoAdaptiveFollowUp,
  buildDemoCourse,
  buildDemoInterviewEvaluation,
  buildDemoInterviewQuestions,
  buildDemoLesson,
  buildDemoQuiz,
  buildDemoTutorReply,
} from '../services/demoFallback.js';
import * as store from '../db/store.js';

const router = express.Router();

const ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
const ALLOWED_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced']);
const ALLOWED_STT_MODES = new Set(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/opus',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
  'video/webm',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return cb(null, true);
    }
    const err = new Error('Unsupported audio format.');
    err.status = 400;
    err.name = 'InvalidAudioType';
    return cb(err);
  },
});

function handleUpload(req, res, next) {
  upload.single('audio')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'Audio recording exceeds the 5 MB limit.',
        code: 'PayloadTooLarge',
      });
    }
    return res.status(err.status || 400).json({
      error: err.message || 'Invalid audio upload.',
      code: err.name || 'BadRequest',
    });
  });
}

// Endpoint-specific AI rate limiters
const courseGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 6,
  maxPerIp: 12,
  name: 'courses_generate',
});
const lessonGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 12,
  maxPerIp: 24,
  name: 'lesson_generate',
});
const exerciseLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 15,
  maxPerIp: 30,
  name: 'exercise_check',
});
const tutorLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 20,
  maxPerIp: 40,
  name: 'tutor_chat',
});
const quizGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 10,
  maxPerIp: 20,
  name: 'quiz_generate',
});
const sttLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 15,
  maxPerIp: 30,
  name: 'voice_stt',
});
const ttsLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 20,
  maxPerIp: 40,
  name: 'voice_tts',
});

function sanitizeLogMessage(msg) {
  return String(msg || '').replace(/sk_[a-zA-Z0-9_-]+/g, '[REDACTED_KEY]');
}

function handleApiError(res, err) {
  const safeMsg = sanitizeLogMessage(err?.message);
  console.error(`[API Error] ${err?.name || 'Error'} (${err?.status || 500}): ${safeMsg}`);

  const status = err?.status || 500;
  if (status >= 500) {
    const isUpstream = err?.name === 'SarvamApiError';
    return res.status(isUpstream ? 502 : 500).json({
      error: isUpstream
        ? 'Sarvam AI service is temporarily unavailable. Please try again.'
        : 'An unexpected server error occurred.',
      code: isUpstream ? 'UpstreamUnavailable' : 'InternalError',
    });
  }

  return res.status(status).json({
    error: err?.message || 'Invalid request.',
    code: err?.name || 'BadRequest',
  });
}

function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_IMAGE_MIMES.has(baseMime)) return cb(null, true);
    const err = new Error('Unsupported image format (use PNG, JPEG, or WebP).');
    err.status = 400;
    err.name = 'InvalidImageType';
    return cb(err);
  },
});

function handleImageUpload(req, res, next) {
  uploadImage.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Image exceeds the 4 MB limit.', code: 'PayloadTooLarge' });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid image upload.', code: err.name || 'BadRequest' });
  });
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    sarvamConfigured: isSarvamConfigured(),
    aiConfigured: isAnyLlmConfigured(),
    capabilities: {
      sarvam: isSarvamConfigured(),
      supabase: isSupabaseConfigured(),
      redis: isUpstashConfigured(),
      tavily: isTavilyConfigured(),
      gemini: isGeminiConfigured(),
    },
    mode: isAnyLlmConfigured() ? 'live' : 'demo',
    models: config.models,
    languages: SUPPORTED_LANGUAGES,
  });
});

router.get('/health/live', (_req, res) => {
  res.json({
    ok: true,
    uptimeSeconds: Math.round(process.uptime()),
    pid: process.pid,
    timestamp: new Date().toISOString(),
  });
});

router.get('/health/ready', async (_req, res) => {
  const [storeHealth, redisHealth] = await Promise.all([
    store.checkStoreHealth(),
    checkRedisHealth(),
  ]);
  const ready = Boolean(storeHealth.ok);
  const degraded = Boolean(
    storeHealth.supabase?.degraded || (redisHealth.configured && !redisHealth.ok)
  );
  res.status(ready ? 200 : 503).json({
    ok: ready,
    status: !ready ? 'unavailable' : degraded ? 'degraded' : 'ok',
    checks: {
      store: storeHealth,
      redis: redisHealth,
    },
    timestamp: new Date().toISOString(),
  });
});

const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 20,
  maxPerIp: 30,
  name: 'auth',
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get('/auth/me', (req, res) => {
  if (!req.userId) {
    return res.json({ authenticated: false, user: null });
  }
  const user = store.getUserById(req.userId);
  if (!user) {
    clearAuthCookie(res, req);
    return res.json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user });
});

router.post('/auth/register', authLimiter, (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const preferredLanguage = isSupportedLanguage(req.body?.preferredLanguage)
      ? req.body.preferredLanguage
      : 'en-IN';

    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Name must be between 2 and 60 characters.', code: 'BadRequest' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.', code: 'BadRequest' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.', code: 'BadRequest' });
    }

    const user = store.createUser({ name, email, password, preferredLanguage });
    store.trackEvent(user.id, 'user_registered', { preferredLanguage });
    if (req.anonymousSessionId || (!req.userId && req.sessionId)) {
      store.migrateSessionData(req.anonymousSessionId || req.sessionId, user.id);
    }
    setAuthCookie(res, req, user.id);
    return res.status(201).json({ authenticated: true, user });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/auth/login', authLimiter, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!EMAIL_RE.test(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.', code: 'BadRequest' });
    }

    const user = store.authenticateUser({ email, password });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.', code: 'InvalidCredentials' });
    }

    if (req.anonymousSessionId || (!req.userId && req.sessionId)) {
      store.migrateSessionData(req.anonymousSessionId || req.sessionId, user.id);
    }
    setAuthCookie(res, req, user.id);
    return res.json({ authenticated: true, user });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/auth/logout', (req, res) => {
  clearAuthCookie(res, req);
  return res.json({ authenticated: false, user: null });
});

router.get('/account/entitlements', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  return res.json(store.getUserEntitlements(req.userId));
});

router.post('/account/upgrade', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  try {
    const plan = String(req.body?.plan || 'pro').toLowerCase();
    const user = store.updateUserPlan(req.userId, plan);
    return res.json({ user, entitlements: store.getUserEntitlements(req.userId) });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.patch('/account/profile', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  try {
    const { name, bio, preferredLanguage, dailyGoalMinutes, avatarColor, preferences } =
      req.body || {};
    if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2)) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (preferredLanguage !== undefined && !isSupportedLanguage(preferredLanguage)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    const user = store.updateUserProfile(req.userId, {
      name,
      bio,
      preferredLanguage,
      dailyGoalMinutes,
      avatarColor,
      preferences,
    });
    return res.json({ user });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/account/password', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    store.changeUserPassword(req.userId, { currentPassword, newPassword });
    return res.json({ updated: true });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.get('/certificates', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  return res.json({ certificates: store.listUserCertificates(req.userId) });
});

router.post('/certificates/issue', async (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  try {
    const courseId = String(req.body?.courseId || '').trim();
    if (!ID_RE.test(courseId)) {
      return res.status(400).json({ error: 'Invalid course ID.', code: 'BadRequest' });
    }
    const certificate = await store.issueCertificate({ userId: req.userId, courseId });
    store.trackEvent(req.userId, 'certificate_issued', { courseId, certId: certificate.id });
    return res.status(201).json({ certificate });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.get('/certificates/verify/:certId', (req, res) => {
  const certId = String(req.params.certId || '').trim();
  const cert = store.getCertificateById(certId);
  if (!cert) {
    return res.status(404).json({ verified: false, error: 'Certificate not found.', code: 'NotFound' });
  }
  return res.json(cert);
});

router.get('/account/export', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  const data = store.exportUserData(req.userId);
  if (!data) {
    return res.status(404).json({ error: 'Account not found.', code: 'NotFound' });
  }
  res.setHeader('Content-Disposition', 'attachment; filename="skillsaathi-data-export.json"');
  return res.json(data);
});

router.delete('/account', (req, res) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  try {
    store.deleteUserAccount(req.userId);
    clearAuthCookie(res, req);
    return res.json({ deleted: true });
  } catch (err) {
    return handleApiError(res, err);
  }
});

function requireAdmin(req, res, next) {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required.', code: 'Unauthorized' });
  }
  const user = store.getUserById(req.userId);
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.', code: 'Forbidden' });
  }
  return next();
}

router.get('/admin/overview', requireAdmin, (_req, res) => {
  return res.json({
    overview: store.getAdminOverview(),
    telemetry: getMetricsSnapshot({
      circuitBreakers: getProviderBreakerSnapshots(),
    }),
  });
});

// ---------------- AI Interview Arena ----------------

const ALLOWED_INTERVIEW_LEVELS = new Set(['Junior', 'Mid-Level', 'Senior']);

function computeInterviewVerdict(overallScore) {
  if (overallScore >= 85) return 'Strong Hire';
  if (overallScore >= 70) return 'Hire';
  if (overallScore >= 55) return 'Borderline — Practice More';
  return 'Needs Practice';
}

router.get('/interviews', (req, res) => {
  return res.json({ interviews: store.listInterviewSessions(req.sessionId) });
});

router.post('/interviews/start', quizGenLimiter, async (req, res) => {
  try {
    const roleTitle = String(req.body?.roleTitle || '').trim();
    const difficulty = ALLOWED_INTERVIEW_LEVELS.has(req.body?.difficulty)
      ? req.body.difficulty
      : 'Mid-Level';
    const language = isSupportedLanguage(req.body?.language) ? req.body.language : 'en-IN';
    const durationMinutes = [10, 20, 30].includes(Number(req.body?.durationMinutes))
      ? Number(req.body.durationMinutes)
      : 30;
    const adaptive = req.body?.adaptive !== false;
    const maxQuestions = adaptive
      ? durationMinutes >= 30
        ? 8
        : durationMinutes >= 20
        ? 6
        : 4
      : Math.min(8, Math.max(2, Math.round(Number(req.body?.questionCount) || 3)));
    const initialCount = adaptive ? 1 : maxQuestions;

    if (roleTitle.length < 2 || roleTitle.length > 80) {
      return res.status(400).json({ error: 'Role or topic must be between 2 and 80 characters.' });
    }

    const langMeta = getLanguageMeta(language);
    const interviewCacheKey = buildInterviewCacheKey({
      roleTitle,
      difficulty,
      language: langMeta.code,
      questionCount: initialCount,
    });
    let questions;
    let isDemo = false;
    let cachedHit = false;

    if (!isAnyLlmConfigured()) {
      questions = buildDemoInterviewQuestions({ roleTitle, difficulty, questionCount: initialCount });
      isDemo = true;
    } else {
      const cachedQuestions = !req.body?.force ? await cacheGet(interviewCacheKey) : null;
      if (Array.isArray(cachedQuestions) && cachedQuestions.length > 0) {
        questions = cachedQuestions;
        cachedHit = true;
      } else {
        const { data: parsed } = await coalesceInFlight(`interview:${interviewCacheKey}`, () =>
          generateStructuredJson({
            sarvamModel: config.models.curriculum,
            temperature: 0.45,
            maxTokens: 1400,
            messages: [
              {
                role: 'system',
                content: `You are a senior technical interviewer. Generate ${initialCount} realistic ${difficulty} interview question(s) for "${roleTitle}".
Write in ${langMeta.name} (${langMeta.nativeName}) keeping technical terms accurate.
Return ONLY valid JSON:
{
  "questions": [
    {
      "question": "Clear interview question",
      "focusArea": "Short 2-4 word skill area",
      "expectedKeyPoints": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`,
              },
              {
                role: 'user',
                content: `Role/Topic: ${roleTitle}\nDifficulty: ${difficulty}\nCount: ${initialCount}`,
              },
            ],
          })
        );
        questions =
          Array.isArray(parsed?.questions) && parsed.questions.length > 0
            ? parsed.questions.slice(0, initialCount)
            : buildDemoInterviewQuestions({ roleTitle, difficulty, questionCount: initialCount });
        if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
          await cacheSet(interviewCacheKey, questions, 60 * 60 * 24 * 7);
        }
      }
    }

    if (req.userId && !cachedHit) {
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const interview = store.createInterviewSession(req.sessionId, {
      roleTitle,
      difficulty,
      language: langMeta.code,
      questions,
      durationMinutes,
      adaptive,
      maxQuestions,
    });
    store.trackEvent(req.userId || req.sessionId, 'interview_started', {
      interviewId: interview.id,
      roleTitle,
      difficulty,
    });

    return res.status(201).json({ interview, isDemo });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/interviews/:interviewId/answer', tutorLimiter, async (req, res) => {
  try {
    const interviewId = String(req.params.interviewId || '').trim();
    if (!ID_RE.test(interviewId)) {
      return res.status(400).json({ error: 'Invalid interview ID.' });
    }

    const interview = store.getInterviewSession(req.sessionId, interviewId);
    if (!interview) {
      return res.status(404).json({ error: 'Interview session not found.' });
    }

    const questionIndex = Number(req.body?.questionIndex);
    const answerText = String(req.body?.answerText || '').trim();
    const question = interview.questions?.[questionIndex];
    if (!question) {
      return res.status(400).json({ error: 'Invalid question index.' });
    }
    if (answerText.length < 3 || answerText.length > 4000) {
      return res.status(400).json({ error: 'Answer must be between 3 and 4000 characters.' });
    }

    const langMeta = getLanguageMeta(interview.language);
    let evaluation;
    let isDemo = false;

    if (!isAnyLlmConfigured()) {
      evaluation = buildDemoInterviewEvaluation({ question, answerText });
      isDemo = true;
    } else {
      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.tutor,
        tier: 'fast',
        temperature: 0.35,
        maxTokens: 600,
        messages: [
          {
            role: 'system',
            content: `You are a constructive senior interviewer evaluating a ${interview.difficulty} candidate for "${interview.roleTitle}".
Respond in ${langMeta.name} (${langMeta.nativeName}) keeping technical terms accurate.
Return ONLY valid JSON:
{
  "score": 8,
  "strengths": "What the candidate did well (1-2 sentences)",
  "improvements": "What was missing or could be sharper (1-2 sentences)",
  "sampleAnswer": "Concise model answer (2-3 sentences)"
}`,
          },
          {
            role: 'user',
            content: `Question: ${question.question}\nExpected points: ${(question.expectedKeyPoints || []).join(', ')}\nCandidate Answer: ${answerText}`,
          },
        ],
      });
      evaluation = {
        score: Math.min(10, Math.max(1, Math.round(Number(parsed?.score) || 7))),
        strengths: String(parsed?.strengths || 'Good effort addressing the prompt.'),
        improvements: String(parsed?.improvements || 'Add concrete metrics and trade-offs.'),
        sampleAnswer: String(parsed?.sampleAnswer || ''),
      };
    }

    if (req.userId) {
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const nextTurns = [...(interview.turns || [])].filter((t) => t.questionIndex !== questionIndex);
    nextTurns.push({
      questionIndex,
      question: question.question,
      focusArea: question.focusArea,
      answerText,
      score: evaluation.score,
      strengths: evaluation.strengths,
      improvements: evaluation.improvements,
      sampleAnswer: evaluation.sampleAnswer,
      answeredAt: new Date().toISOString(),
    });
    nextTurns.sort((a, b) => a.questionIndex - b.questionIndex);

    // Adaptive Follow-Up: generate the next question dynamically based on the candidate's answer
    const nextQuestions = [...(interview.questions || [])];
    const maxQs = interview.maxQuestions || nextQuestions.length;
    if (interview.adaptive && nextTurns.length < maxQs && nextQuestions.length <= nextTurns.length) {
      let followUp;
      if (!isAnyLlmConfigured()) {
        followUp = buildDemoAdaptiveFollowUp({
          roleTitle: interview.roleTitle,
          answerText,
          score: evaluation.score,
          turnNumber: nextTurns.length,
        });
      } else {
        const { data: nextParsed } = await generateStructuredJson({
          sarvamModel: config.models.tutor,
          tier: 'fast',
          temperature: 0.45,
          maxTokens: 500,
          messages: [
            {
              role: 'system',
              content: `You are a senior interviewer conducting an adaptive ${interview.difficulty} interview for "${interview.roleTitle}".
Based on the candidate's previous answer (scored ${evaluation.score}/10), generate ONE targeted follow-up question in ${langMeta.name} (${langMeta.nativeName}) that probes deeper into what they said (or steps down to fundamentals if score <= 5, or escalates to scale/trade-offs if score >= 8).
Return ONLY valid JSON:
{
  "question": "Targeted follow-up question",
  "focusArea": "2-4 word focus area",
  "expectedKeyPoints": ["Point 1", "Point 2"],
  "adaptiveReason": "1-sentence reason why this follows up on their answer"
}`,
            },
            {
              role: 'user',
              content: `Previous Question: ${question.question}\nCandidate Answer: ${answerText}\nScore: ${evaluation.score}/10`,
            },
          ],
        });
        followUp = nextParsed?.question
          ? {
              question: String(nextParsed.question),
              focusArea: String(nextParsed.focusArea || 'Adaptive Follow-Up'),
              expectedKeyPoints: Array.isArray(nextParsed.expectedKeyPoints)
                ? nextParsed.expectedKeyPoints
                : ['Trade-offs', 'Concrete example'],
              adaptiveReason: String(
                nextParsed.adaptiveReason || `Follow-up based on your Round ${nextTurns.length} response.`
              ),
            }
          : buildDemoAdaptiveFollowUp({
              roleTitle: interview.roleTitle,
              answerText,
              score: evaluation.score,
              turnNumber: nextTurns.length,
            });
      }
      nextQuestions.push(followUp);
    }

    const allAnswered = nextTurns.length >= (interview.adaptive ? maxQs : nextQuestions.length);
    const avgOutOfTen =
      nextTurns.reduce((sum, t) => sum + Number(t.score || 0), 0) / Math.max(1, nextTurns.length);
    const overallScore = allAnswered ? Math.round(avgOutOfTen * 10) : null;
    const verdict = allAnswered ? computeInterviewVerdict(overallScore) : null;

    const updated = store.updateInterviewSession(req.sessionId, interviewId, {
      questions: nextQuestions,
      turns: nextTurns,
      overallScore,
      verdict,
      status: allAnswered ? 'completed' : 'in_progress',
      completedAt: allAnswered ? new Date().toISOString() : null,
    });

    if (allAnswered) {
      store.trackEvent(req.userId || req.sessionId, 'interview_completed', {
        interviewId,
        overallScore,
        verdict,
      });
    }

    return res.json({
      interview: updated,
      evaluation,
      isDemo,
    });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/interviews/:interviewId/finish', (req, res) => {
  try {
    const interviewId = String(req.params.interviewId || '').trim();
    if (!ID_RE.test(interviewId)) {
      return res.status(400).json({ error: 'Invalid interview ID.' });
    }
    const interview = store.getInterviewSession(req.sessionId, interviewId);
    if (!interview) {
      return res.status(404).json({ error: 'Interview session not found.' });
    }
    const turns = interview.turns || [];
    const avgOutOfTen =
      turns.length > 0
        ? turns.reduce((sum, t) => sum + Number(t.score || 0), 0) / turns.length
        : 0;
    const overallScore = Math.round(avgOutOfTen * 10);
    const verdict = computeInterviewVerdict(overallScore);

    const updated = store.updateInterviewSession(req.sessionId, interviewId, {
      turns,
      overallScore,
      verdict,
      status: 'completed',
      completedAt: new Date().toISOString(),
    });
    return res.json({ interview: updated });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// ---------------- Feynman Teach-Back Mode ----------------

router.post('/lessons/:lessonId/feynman', exerciseLimiter, async (req, res) => {
  try {
    const lessonId = String(req.params.lessonId || '').trim();
    const { courseId, explanation, language = 'en-IN' } = req.body || {};
    if (!isValidId(lessonId) || !isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    const cleanExp = String(explanation || '').trim();
    if (cleanExp.length < 10 || cleanExp.length > 3000) {
      return res.status(400).json({
        error: 'Your teach-back explanation must be between 10 and 3,000 characters.',
      });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const langMeta = getLanguageMeta(language);
    let result;
    let isDemo = false;

    if (!isAnyLlmConfigured()) {
      const words = cleanExp.split(/\s+/).filter(Boolean).length;
      const clarityScore = words >= 30 ? 9 : words >= 16 ? 8 : 6;
      isDemo = true;
      result = {
        isDemo: true,
        clarityScore,
        praise: `Great job explaining "${found.lesson.title}" in your own words!`,
        jargonFlags: words < 15 ? ['Needs a simple real-world analogy'] : [],
        missingLinks:
          words < 25
            ? [`Explain why ${found.lesson.title} matters in practice or what happens if a step is skipped.`]
            : [],
        followUpQuestion: `As a curious beginner: how would you show "${found.lesson.title}" with one tiny everyday example?`,
      };
    } else {
      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.tutor,
        tier: 'fast',
        temperature: 0.4,
        maxTokens: 600,
        messages: [
          {
            role: 'system',
            content: `You are a curious beginner student using the Feynman Technique to test if the learner truly understands "${found.lesson.title}" in ${course.skill}.
Respond in ${langMeta.name} (${langMeta.nativeName}).
Spot any undefined jargon, hand-wavy logic, or skipped steps. Return ONLY valid JSON:
{
  "clarityScore": 8,
  "praise": "What was crystal clear (1 sentence)",
  "jargonFlags": ["Any unexplained jargon term"],
  "missingLinks": ["Any skipped logical step"],
  "followUpQuestion": "One curious beginner question to test deeper understanding"
}`,
          },
          {
            role: 'user',
            content: `Lesson: ${found.lesson.title} (${found.lesson.summary})\nLearner's explanation: ${cleanExp}`,
          },
        ],
      });
      result = {
        isDemo: false,
        clarityScore: Math.min(10, Math.max(1, Math.round(Number(parsed?.clarityScore) || 7))),
        praise: String(parsed?.praise || 'Nice clear explanation!'),
        jargonFlags: Array.isArray(parsed?.jargonFlags) ? parsed.jargonFlags.slice(0, 4) : [],
        missingLinks: Array.isArray(parsed?.missingLinks) ? parsed.missingLinks.slice(0, 4) : [],
        followUpQuestion: String(parsed?.followUpQuestion || 'Can you give one quick example?'),
      };
    }

    if (req.userId) {
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }
    store.trackEvent(req.userId || req.sessionId, 'feynman_teachback', {
      courseId,
      lessonId,
      clarityScore: result.clarityScore,
    });

    return res.json({ result, isDemo });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// ---------------- Active Recall Flashcards (Interleaved) ----------------

router.get('/flashcards/due', async (req, res) => {
  try {
    const appState = await store.getAppState(req.sessionId);
    const dueIds = new Set((appState.dueReviews || []).map((d) => d.lessonId));
    const perCourseBuckets = [];

    for (const course of appState.courses || []) {
      const courseCards = [];
      for (const mod of course.modules || []) {
        for (const lesson of mod.lessons || []) {
          const content = appState.lessonContents?.[lesson.id];
          const isDue = dueIds.has(lesson.id);
          if (content?.knowledgeCheck?.length) {
            content.knowledgeCheck.forEach((kc, idx) => {
              courseCards.push({
                id: `${lesson.id}_kc_${idx}`,
                courseId: course.id,
                courseTitle: course.title,
                skill: course.skill,
                lessonId: lesson.id,
                lessonTitle: lesson.title,
                prompt: kc.question,
                answer: `${kc.options?.[kc.correctIndex] || ''}${kc.explanation ? ` — ${kc.explanation}` : ''}`,
                isDue,
              });
            });
          } else if (content?.keyTakeaways?.length) {
            courseCards.push({
              id: `${lesson.id}_kt_0`,
              courseId: course.id,
              courseTitle: course.title,
              skill: course.skill,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              prompt: `What are the core takeaways of "${lesson.title}" (${course.skill})?`,
              answer: content.keyTakeaways.join(' • '),
              isDue,
            });
          } else {
            courseCards.push({
              id: `${lesson.id}_sum`,
              courseId: course.id,
              courseTitle: course.title,
              skill: course.skill,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              prompt: `Recall the key idea behind "${lesson.title}" in ${course.skill}.`,
              answer: lesson.summary || `Core concept from ${mod.title}`,
              isDue,
            });
          }
        }
      }
      if (courseCards.length > 0) {
        // Prioritize due cards first inside each course bucket
        courseCards.sort((a, b) => Number(b.isDue) - Number(a.isDue));
        perCourseBuckets.push(courseCards);
      }
    }

    // Interleave cards round-robin across courses for better retention
    const interleaved = [];
    let round = 0;
    while (interleaved.length < 15) {
      let added = false;
      for (const bucket of perCourseBuckets) {
        if (bucket[round]) {
          interleaved.push(bucket[round]);
          added = true;
          if (interleaved.length >= 15) break;
        }
      }
      if (!added) break;
      round += 1;
    }

    return res.json({ cards: interleaved, totalDueLessons: dueIds.size });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// ---------------- Coding Practice Arena (100+ Problems & Test Runner) ----------------

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function runProblemTests(problem, code, { sampleOnly = false } = {}) {
  const casesToRun = sampleOnly
    ? problem.testCases.filter((t) => t.isSample !== false)
    : problem.testCases;
  const results = [];
  const startNs = process.hrtime.bigint();
  let fn;
  try {
    const sandbox = Object.create(null);
    const script = new vm.Script(`${code}\n;typeof ${problem.fnName} === 'function' ? ${problem.fnName} : null;`);
    fn = script.runInNewContext(sandbox, { timeout: 500 });
    if (typeof fn !== 'function') {
      return {
        compileError: `Function "${problem.fnName}" not found. Make sure you define function ${problem.fnName}(...)`,
        passedCount: 0,
        totalCount: casesToRun.length,
        allPassed: false,
        runtimeMs: 0,
        results: [],
      };
    }
  } catch (err) {
    return {
      compileError: err.message,
      passedCount: 0,
      totalCount: casesToRun.length,
      allPassed: false,
      runtimeMs: 0,
      results: [],
    };
  }

  let passedCount = 0;
  for (const tc of casesToRun) {
    try {
      const clonedArgs = JSON.parse(JSON.stringify(tc.args));
      const actual = fn(...clonedArgs);
      const passed = deepEqual(actual, tc.expected);
      if (passed) passedCount += 1;
      results.push({
        description: tc.description,
        isSample: tc.isSample !== false,
        passed,
        input: tc.args,
        expected: tc.expected,
        actual: actual === undefined ? 'undefined' : actual,
      });
    } catch (err) {
      results.push({
        description: tc.description,
        isSample: tc.isSample !== false,
        passed: false,
        input: tc.args,
        expected: tc.expected,
        actual: `Error: ${err.message}`,
      });
    }
  }

  const runtimeMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));

  return {
    compileError: null,
    passedCount,
    totalCount: casesToRun.length,
    allPassed: passedCount === casesToRun.length,
    runtimeMs,
    results,
  };
}

router.get('/practice/problems', (req, res) => {
  const level = req.query.level ? String(req.query.level) : 'All';
  const track = req.query.track ? String(req.query.track) : 'All';
  const search = req.query.search ? String(req.query.search) : '';
  const problems = listProblems({ level, track, search });
  const submissions = store.listPracticeSubmissions(req.sessionId);
  const solvedCount = Object.values(submissions).filter((s) => s.allPassed).length;

  return res.json({
    problems,
    submissions,
    totalBankCount: listProblems().length,
    solvedCount,
  });
});

router.post('/practice/run', (req, res) => {
  try {
    const problemId = String(req.body?.problemId || '').trim();
    const courseId = req.body?.courseId ? String(req.body.courseId).trim() : null;
    const code = String(req.body?.code || '');
    const mode = req.body?.mode === 'sample' ? 'sample' : 'submit';

    const problem = getProblemById(problemId);
    if (!problem) {
      return res.status(404).json({ error: 'Practice problem not found.' });
    }
    if (!code.trim() || code.length > 10_000) {
      return res.status(400).json({ error: 'Code must be between 1 and 10,000 characters.' });
    }

    const runResult = runProblemTests(problem, code, { sampleOnly: mode === 'sample' });
    if (mode === 'submit') {
      store.savePracticeSubmission(req.sessionId, {
        problemId,
        courseId,
        code,
        passedCount: runResult.passedCount,
        totalCount: runResult.totalCount,
        allPassed: runResult.allPassed,
      });

      if (runResult.allPassed) {
        store.trackEvent(req.userId || req.sessionId, 'practice_problem_solved', {
          problemId,
          level: problem.level,
          track: problem.track,
        });
      }
    }

    return res.json({
      mode,
      ...runResult,
      submissions: store.listPracticeSubmissions(req.sessionId),
    });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// ---------------- Placement Aptitude & Reasoning Test Environment ----------------

router.get('/aptitude/sets', (_req, res) => {
  return res.json({
    sets: APTITUDE_SETS.map(({ questionIds: _ids, ...meta }) => meta),
    categories: APTITUDE_CATEGORIES,
    totalBankCount: APTITUDE_QUESTIONS.length,
  });
});

router.get('/aptitude/questions', (req, res) => {
  const category = req.query.category ? String(req.query.category) : 'All';
  const setId = req.query.setId ? String(req.query.setId) : '';
  const count = Math.min(30, Math.max(5, Number(req.query.count) || 15));
  const rawQuestions = getAptitudeQuestions({ category, count, setId });

  // Strip correctIndex and explanation so answers cannot be inspected during an exam
  const questions = rawQuestions.map(({ correctIndex: _c, explanation: _e, ...safe }) => safe);
  return res.json({
    questions,
    categories: APTITUDE_CATEGORIES,
    totalBankCount: APTITUDE_QUESTIONS.length,
  });
});

router.get('/aptitude/history', (req, res) => {
  return res.json({
    attempts: store.listAptitudeAttempts(req.sessionId),
    categories: APTITUDE_CATEGORIES,
    totalBankCount: APTITUDE_QUESTIONS.length,
  });
});

router.post('/aptitude/submit', (req, res) => {
  try {
    const mode = String(req.body?.mode || 'mock') === 'practice' ? 'practice' : 'mock';
    const category = String(req.body?.category || 'All');
    const questionIds = Array.isArray(req.body?.questionIds) ? req.body.questionIds : [];
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const timeTakenSeconds = Number(req.body?.timeTakenSeconds) || 0;

    if (questionIds.length === 0 || questionIds.length > 50) {
      return res.status(400).json({ error: 'Invalid questionIds list.' });
    }

    const graded = gradeAptitudeAttempt({ questionIds, answers });
    const attempt = store.saveAptitudeAttempt(req.sessionId, {
      mode,
      category,
      score: graded.score,
      total: graded.total,
      percentage: graded.percentage,
      timeTakenSeconds,
      sectionBreakdown: graded.sectionBreakdown,
    });

    store.trackEvent(req.userId || req.sessionId, 'aptitude_test_submitted', {
      mode,
      category,
      percentage: graded.percentage,
    });

    return res.status(201).json({
      attempt,
      ...graded,
      history: store.listAptitudeAttempts(req.sessionId),
    });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// ---------------- Notes / Syllabus to Quest ----------------

router.post('/courses/from-notes', courseGenLimiter, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const notes = String(req.body?.notes || '').trim();
    const level = ALLOWED_LEVELS.has(req.body?.level) ? req.body.level : 'Beginner';
    const language = isSupportedLanguage(req.body?.language) ? req.body.language : 'en-IN';
    const safeMinutes = Math.min(180, Math.max(10, Math.round(Number(req.body?.dailyMinutes) || 30)));

    if (title.length < 2 || title.length > 80) {
      return res.status(400).json({ error: 'Title/topic must be between 2 and 80 characters.' });
    }
    if (notes.length < 20 || notes.length > 8000) {
      return res.status(400).json({ error: 'Notes must be between 20 and 8,000 characters.' });
    }

    if (req.userId) {
      const ent = store.getUserEntitlements(req.userId);
      if (ent.usage.activeQuests >= ent.limits.maxActiveQuests) {
        return res.status(403).json({
          error: `Your ${ent.label} plan allows up to ${ent.limits.maxActiveQuests} active quests.`,
          code: 'PlanLimitReached',
        });
      }
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const langMeta = getLanguageMeta(language);
    let generated;

    if (!isAnyLlmConfigured()) {
      generated = buildDemoCourse({
        skill: title,
        level,
        goal: `Master your custom notes (${notes.slice(0, 60)}...)`,
        dailyMinutes: safeMinutes,
        language: langMeta.code,
      });
    } else {
      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.curriculum,
        temperature: 0.4,
        maxTokens: 2400,
        messages: [
          {
            role: 'system',
            content: `You are SkillSaathi, an expert curriculum architect. Convert the learner's pasted notes/syllabus into a structured 3-module learning quest in ${langMeta.name} (${langMeta.nativeName}).
Return ONLY valid JSON:
{
  "title": "Course title",
  "subtitle": "1-sentence description",
  "estimatedWeeks": 2,
  "modules": [
    {
      "title": "Module title",
      "milestone": "What learner can do after this module",
      "lessons": [
        { "title": "Lesson title", "summary": "Short summary", "durationMinutes": 20 }
      ]
    }
  ]
}`,
          },
          {
            role: 'user',
            content: `Topic: ${title}\nLevel: ${level}\nDaily minutes: ${safeMinutes}\n\nLearner Notes / Syllabus:\n${notes}`,
          },
        ],
      });
      generated = { ...parsed, isDemo: false };
    }

    const course = await store.createCourse(req.sessionId, {
      skill: title,
      title: String(generated.title || `${title} Study Quest`).slice(0, 160),
      subtitle: String(generated.subtitle || `Custom study quest from your notes`).slice(0, 300),
      level,
      goal: 'Master custom study notes',
      dailyMinutes: safeMinutes,
      language: langMeta.code,
      estimatedWeeks: Math.min(24, Math.max(1, Number(generated.estimatedWeeks) || 2)),
      modules: generated.modules,
      isDemo: Boolean(generated.isDemo),
    });

    store.trackEvent(req.userId || req.sessionId, 'course_created_from_notes', {
      courseId: course.id,
      skill: course.skill,
    });

    return res.status(201).json({ course, isDemo: Boolean(generated.isDemo) });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.get('/metrics', (_req, res) => {
  res.json(
    getMetricsSnapshot({
      circuitBreakers: getProviderBreakerSnapshots(),
    })
  );
});

router.get('/state', async (req, res) => {
  try {
    const appState = await store.getAppState(req.sessionId);
    res.json({
      ...appState,
      sarvamConfigured: isSarvamConfigured(),
      aiConfigured: isAnyLlmConfigured(),
      capabilities: {
        sarvam: isSarvamConfigured(),
        supabase: isSupabaseConfigured(),
        redis: isUpstashConfigured(),
        tavily: isTavilyConfigured(),
        gemini: isGeminiConfigured(),
      },
      languages: SUPPORTED_LANGUAGES,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

const aiIdempotency = idempotencyMiddleware({ ttlSeconds: 600 });

router.post('/courses/generate', courseGenLimiter, aiIdempotency, async (req, res) => {
  try {
    const { skill, level = 'Beginner', goal, dailyMinutes = 30, language = 'en-IN' } = req.body || {};

    if (!skill || typeof skill !== 'string' || skill.trim().length < 2 || skill.trim().length > 80) {
      return res.status(400).json({ error: 'Skill must be between 2 and 80 characters.' });
    }
    if (!goal || typeof goal !== 'string' || goal.trim().length < 3 || goal.trim().length > 240) {
      return res.status(400).json({ error: 'Learning goal must be between 3 and 240 characters.' });
    }
    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Level must be Beginner, Intermediate, or Advanced.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    if (req.userId) {
      const ent = store.getUserEntitlements(req.userId);
      if (ent.usage.activeQuests >= ent.limits.maxActiveQuests) {
        return res.status(403).json({
          error: `Your ${ent.label} plan allows up to ${ent.limits.maxActiveQuests} active quests. Upgrade to Pro for unlimited quests.`,
          code: 'PlanLimitReached',
        });
      }
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const cleanSkill = skill.trim();
    const cleanGoal = goal.trim();
    const safeMinutes = Math.min(180, Math.max(10, Math.round(Number(dailyMinutes) || 30)));
    const langMeta = getLanguageMeta(language);

    let generated;
    if (!isAnyLlmConfigured()) {
      generated = buildDemoCourse({
        skill: cleanSkill,
        level,
        goal: cleanGoal,
        dailyMinutes: safeMinutes,
        language: langMeta.code,
      });
    } else {
      const systemPrompt = `You are SkillSaathi, an expert curriculum architect. Design a practical, motivating, bite-sized learning roadmap.
Return ONLY valid JSON matching this exact schema (no markdown commentary outside JSON):
{
  "title": "Course Title",
  "subtitle": "One-sentence motivating overview",
  "estimatedWeeks": 3,
  "modules": [
    {
      "title": "Module 1: ...",
      "milestone": "Concrete milestone achieved after this module",
      "lessons": [
        {
          "title": "Lesson title",
          "summary": "1-sentence practical outcome",
          "durationMinutes": 20
        }
      ]
    }
  ]
}
Create 3 modules with 2-3 lessons each (6-8 lessons total), calibrated to ${safeMinutes} min/day and ${level} level.
Write titles and summaries in ${langMeta.name} (${langMeta.nativeName}), keeping standard technical terms clear.`;

      const userPrompt = `Skill: ${cleanSkill}
Current Experience Level: ${level}
Learner Goal: ${cleanGoal}
Daily Study Time: ${safeMinutes} minutes
Preferred Language: ${langMeta.name} (${langMeta.code})`;

      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.curriculum,
        temperature: 0.4,
        maxTokens: 2000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });

      if (!Array.isArray(parsed.modules) || parsed.modules.length === 0) {
        throw new SarvamApiError('Generated roadmap did not contain modules', 502);
      }
      generated = { ...parsed, isDemo: false };
    }

    const course = await store.createCourse(req.sessionId, {
      skill: cleanSkill,
      title: String(generated.title || `${cleanSkill} Learning Path`).slice(0, 160),
      subtitle: String(generated.subtitle || `Personalised ${level} roadmap for ${cleanGoal}`).slice(0, 300),
      level,
      goal: cleanGoal,
      dailyMinutes: safeMinutes,
      language: langMeta.code,
      estimatedWeeks: Math.min(24, Math.max(1, Number(generated.estimatedWeeks) || 3)),
      modules: generated.modules,
      isDemo: generated.isDemo,
    });
    store.trackEvent(req.userId || req.sessionId, 'course_created', {
      courseId: course.id,
      skill: course.skill,
      language: course.language,
    });

    res.status(201).json({ course, isDemo: generated.isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.delete('/courses/:courseId', async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Invalid course ID.' });
    }
    const deleted = await store.deleteCourse(req.sessionId, courseId);
    if (!deleted) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/:courseId/lessons/:lessonId/generate', lessonGenLimiter, aiIdempotency, async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid course or lesson ID.' });
    }

    const { force = false, language, style = 'standard' } = req.body || {};
    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const targetLang = language || course.language;
    if (!isSupportedLanguage(targetLang)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    const targetStyle = style === 'codemix' ? 'codemix' : 'standard';

    const existing = await store.getLessonContent(req.sessionId, lessonId);
    if (existing && !force && existing.language === targetLang && (existing.style || 'standard') === targetStyle) {
      return res.json({ content: existing, cached: true });
    }

    const sharedKey = buildLessonCacheKey({
      skill: course.skill,
      level: course.level,
      language: `${targetLang}:${targetStyle}`,
      lessonTitle: found.lesson.title,
    });
    if (!force && isAnyLlmConfigured()) {
      const sharedCached = await cacheGet(sharedKey);
      if (sharedCached) {
        await store.saveLessonContent(req.sessionId, courseId, lessonId, sharedCached);
        return res.json({ content: sharedCached, cached: true, sharedCache: true });
      }
    }

    const langMeta = getLanguageMeta(targetLang);
    let content;

    if (!isAnyLlmConfigured()) {
      content = buildDemoLesson({ course, lesson: found.lesson, language: langMeta.code });
    } else {
      const grounding = await searchGroundingContext(`${course.skill} ${found.lesson.title} practical guide`);
      const styleInstruction =
        targetStyle === 'codemix' && langMeta.code !== 'en-IN'
          ? `Explain concepts in natural code-mixed ${langMeta.name} + English (everyday conversational tone with relatable Indian analogies like UPI, cricket, or local shops), keeping technical keywords in English.`
          : `Write in ${langMeta.name} (${langMeta.nativeName}), keeping technical keywords accurate.`;

      const systemPrompt = `You are SkillSaathi, a warm, crystal-clear personal tutor. Create a comprehensive, in-depth interactive lesson.
Return ONLY valid JSON with this exact schema:
{
  "objectives": ["Objective 1", "Objective 2", "Objective 3", "Objective 4"],
  "explanation": "Rich, thorough 4-5 paragraph explanation tailored to ${course.level} learners covering: (1) core intuition & why it matters, (2) step-by-step mechanics, (3) real-world production use cases, and (4) common pitfalls to avoid.",
  "examples": [
    {
      "title": "Practical example title",
      "description": "Detailed walkthrough of what this shows and why it matters",
      "code": "Working code/formula/worked steps snippet (empty string if non-technical)"
    }
  ],
  "keyTakeaways": ["string", "string", "string", "string"],
  "exercise": {
    "prompt": "Hands-on exercise the learner can type an answer or snippet for",
    "hint": "Helpful nudge without giving away the answer"
  },
  "knowledgeCheck": [
    {
      "question": "Concept check MCQ",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this option is correct"
    }
  ]
}
Include 4 learning objectives, 4 key takeaways, 3 knowledgeCheck questions, and 2-3 rich practical examples with clear code or worked steps.
${styleInstruction}`;

      const userPrompt = `Course Skill: ${course.skill}
Level: ${course.level}
Learner Goal: ${course.goal}
Module: ${found.module.title}
Lesson Title: ${found.lesson.title}
Lesson Summary: ${found.lesson.summary}
Language: ${langMeta.name} (${langMeta.code})${
        grounding.contextText ? `\n\nVerified Reference Context:\n${grounding.contextText}` : ''
      }`;

      const { data: parsed } = await coalesceInFlight(
        `lesson:${sharedKey}`,
        () =>
          generateStructuredJson({
            sarvamModel: config.models.curriculum,
            temperature: 0.45,
            maxTokens: 3200,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          })
      );

      const fallbackLinks = buildReferenceLinks({
        skill: course.skill,
        lessonTitle: found.lesson.title,
      });

      content = {
        ...parsed,
        sources: mergeReferenceSources(grounding.sources, fallbackLinks),
        style: targetStyle,
        isDemo: false,
      };
    }

    const enriched = { ...content, language: langMeta.code, style: targetStyle };
    await store.saveLessonContent(req.sessionId, courseId, lessonId, enriched);
    if (!enriched.isDemo) {
      await cacheSet(sharedKey, enriched, 60 * 60 * 24 * 7);
    }
    res.json({ content: enriched, cached: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/complete', async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, durationMinutes = 15, knowledgeScore = null } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const safeDuration = Math.min(180, Math.max(1, Math.round(Number(durationMinutes) || 15)));
    const safeScore =
      knowledgeScore === null || knowledgeScore === undefined
        ? null
        : Math.min(100, Math.max(0, Math.round(Number(knowledgeScore) || 0)));

    await store.markLessonComplete(req.sessionId, courseId, lessonId, safeDuration, safeScore);
    res.json({ ok: true, state: await store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/review', async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, quality = 3 } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const review = await store.updateSpacedRepetition(req.sessionId, courseId, lessonId, quality);
    res.json({ ok: true, review, state: await store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/feedback', async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, rating, note = '' } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    if (!['too_easy', 'just_right', 'too_hard', 'report_issue'].includes(rating)) {
      return res.status(400).json({ error: 'Invalid feedback rating.' });
    }
    const saved = await store.saveLessonFeedback(req.sessionId, { courseId, lessonId, rating, note });
    res.json({ ok: true, feedback: saved });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/exercise/check', exerciseLimiter, async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, submission, language = 'en-IN' } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    if (
      !submission ||
      typeof submission !== 'string' ||
      !submission.trim() ||
      submission.trim().length > 4000
    ) {
      return res
        .status(400)
        .json({ error: 'Exercise submission must be between 1 and 4,000 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    if (req.userId) {
      const ent = store.getUserEntitlements(req.userId);
      if (ent.usage.activeQuests >= ent.limits.maxActiveQuests) {
        return res.status(403).json({
          error: `Your ${ent.label} plan allows up to ${ent.limits.maxActiveQuests} active quests. Upgrade to Pro for unlimited quests.`,
          code: 'PlanLimitReached',
        });
      }
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const lessonContent = await store.getLessonContent(req.sessionId, lessonId);
    const langMeta = getLanguageMeta(language);

    let feedback;
    let rubric = null;
    let isDemo = false;

    if (!isAnyLlmConfigured()) {
      isDemo = true;
      feedback = `[Demo Mode] Nice effort! You addressed "${found.lesson.title}". To improve further, verify your edge cases and test one concrete example against "${course.goal}". (Add SARVAM_API_KEY or GEMINI_API_KEY in .env for live AI grading.)`;
    } else {
      const { data: graded } = await generateStructuredJson({
        sarvamModel: config.models.tutor,
        temperature: 0.35,
        maxTokens: 650,
        messages: [
          {
            role: 'system',
            content: `You are SkillSaathi evaluating a ${course.level} learner's hands-on exercise in ${course.skill}.
Return ONLY valid JSON:
{
  "passed": true,
  "score": 85,
  "strengths": "What they got right",
  "improvement": "One concrete suggestion or correction",
  "summary": "Encouraging 2-sentence overall feedback"
}
Write all text values in ${langMeta.name} (${langMeta.nativeName}).`,
          },
          {
            role: 'user',
            content: `Lesson: ${found.lesson.title}\nExercise Prompt: ${lessonContent?.exercise?.prompt || ''}\nLearner Attempt:\n${submission.trim()}`,
          },
        ],
      });
      rubric = {
        passed: Boolean(graded.passed),
        score: Math.min(100, Math.max(0, Number(graded.score) || 75)),
        strengths: String(graded.strengths || ''),
        improvement: String(graded.improvement || ''),
      };
      feedback = `${graded.summary || ''}${rubric.strengths ? `\n\n✓ ${rubric.strengths}` : ''}${
        rubric.improvement ? `\n→ Next step: ${rubric.improvement}` : ''
      }`.trim();
    }

    await store.saveExerciseFeedback(req.sessionId, courseId, lessonId, submission.trim(), feedback);
    res.json({ feedback, rubric, isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/chat', tutorLimiter, async (req, res) => {
  try {
    const { courseId, lessonId = null, message, language = 'en-IN', mode = 'standard' } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (lessonId !== null && !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid lessonId.' });
    }
    if (!message || typeof message !== 'string' || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({ error: 'Message must be between 1 and 1,500 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    if (req.userId) {
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = lessonId ? store.findLessonInCourse(course, lessonId) : null;
    if (lessonId && !found) {
      return res.status(404).json({ error: 'Lesson not found in this course.' });
    }

    const langMeta = getLanguageMeta(language);
    const cleanMsg = message.trim();

    const history = await store.getTutorMessages(req.sessionId, courseId, 12);
    const userMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'user',
      content: cleanMsg,
      language: langMeta.code,
    });

    let replyText;
    let isDemo = false;
    let usedModel = config.models.tutor;

    const modeRulesMap = {
      socratic: `SOCRATIC MODE STRICT RULE: Do NOT give away the final answer or complete solution directly. Instead, acknowledge the learner's thought, give at most one small hint or analogy, and ask 1-2 guiding questions that lead them to discover the answer themselves.`,
      debugger: `CODE & LOGIC DEBUGGER MODE: Trace the learner's code or reasoning step-by-step, pinpoint the exact assumption, syntax, or edge-case bug, explain why it fails on a concrete input, and show a clean minimal fix.`,
      analogy: `ANALOGY-FIRST MODE: Start with a vivid, relatable everyday analogy (like UPI, cricket, railway reservations, or a local shop) to build crystal-clear intuition before introducing technical terms or code.`,
      standard: `Use simple, clear explanations, practical real-world analogies, and concise code/examples when helpful. End with a short check-in question or suggested next thought when natural.`,
    };
    const activeRule = modeRulesMap[mode] || modeRulesMap.standard;

    if (!isAnyLlmConfigured()) {
      const demo = buildDemoTutorReply({
        message: cleanMsg,
        course,
        lesson: found?.lesson,
        language: langMeta.code,
      });
      replyText =
        mode === 'socratic'
          ? `[Socratic Guide] Before I reveal the answer to "${cleanMsg}", let's think it through: what is the first input or constraint you notice in ${course.skill}? Try breaking it into one small step and tell me what you'd test first!`
          : mode === 'debugger'
            ? `[Debugger Mode] Let's trace "${cleanMsg}" step-by-step: (1) check your input assumptions, (2) test an empty or boundary case, and (3) inspect where actual output diverges from expected in ${course.skill}.`
            : mode === 'analogy'
              ? `[Analogy Mode] Think of "${cleanMsg}" in ${course.skill} like a railway reservation counter: requests queue up in order, get validated once, and return a confirmed ticket—no duplicate work!`
              : demo.reply;
      isDemo = true;
      usedModel = demo.model;
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
Respond in ${langMeta.name} (${langMeta.nativeName}). ${activeRule}`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...compressTutorHistory(history, 4),
        { role: 'user', content: cleanMsg },
      ];

      const completion = await generateTextWithFallback({
        sarvamModel: config.models.tutor,
        temperature: 0.6,
        maxTokens: 900,
        messages: chatMessages,
      });
      replyText = completion.content;
      usedModel = completion.model;
    }

    const assistantMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'assistant',
      content: replyText,
      language: langMeta.code,
      isDemo,
    });

    await store.recordDailyActivity(req.sessionId, { minutes: 2 });
    res.json({ userMessage: userMsg, assistantMessage: assistantMsg, model: usedModel, isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/stream', tutorLimiter, async (req, res) => {
  try {
    const { courseId, lessonId = null, message, language = 'en-IN', mode = 'standard' } = req.body || {};
    if (!isValidId(courseId)) return res.status(400).json({ error: 'Valid courseId is required.' });
    if (lessonId !== null && !isValidId(lessonId)) return res.status(400).json({ error: 'Invalid lessonId.' });
    if (!message || typeof message !== 'string' || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({ error: 'Message must be between 1 and 1,500 characters.' });
    }
    if (!isSupportedLanguage(language)) return res.status(400).json({ error: 'Unsupported language code.' });

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const found = lessonId ? store.findLessonInCourse(course, lessonId) : null;

    const langMeta = getLanguageMeta(language);
    const cleanMsg = message.trim();
    const history = await store.getTutorMessages(req.sessionId, courseId, 12);
    const userMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'user',
      content: cleanMsg,
      language: langMeta.code,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent('user', { userMessage: userMsg });

    let replyText = '';
    let isDemo = false;

    const streamRulesMap = {
      socratic: `SOCRATIC MODE STRICT RULE: Do NOT give away the final answer directly. Give one small hint and ask 1-2 guiding questions so the learner discovers the answer.`,
      debugger: `DEBUGGER MODE: Trace the learner's code or logic step-by-step, identify edge-case or syntax bugs, and provide a minimal fix.`,
      analogy: `ANALOGY-FIRST MODE: Explain first using a vivid everyday analogy before showing technical terms or code.`,
      standard: `Use simple, clear explanations, practical real-world analogies, and concise code/examples when helpful.`,
    };
    const activeStreamRule = streamRulesMap[mode] || streamRulesMap.standard;

    if (!isAnyLlmConfigured()) {
      const demo = buildDemoTutorReply({
        message: cleanMsg,
        course,
        lesson: found?.lesson,
        language: langMeta.code,
      });
      replyText =
        mode === 'socratic'
          ? `[Socratic Guide] Let's discover this step by step! Regarding "${cleanMsg}", what do you think happens first in ${course.skill}, and why?`
          : mode === 'debugger'
            ? `[Debugger Mode] Let's isolate "${cleanMsg}" in ${course.skill}: test the smallest failing input and check boundary conditions first.`
            : mode === 'analogy'
              ? `[Analogy Mode] Picture "${cleanMsg}" like a UPI payment verification: fast lookup, clear status, and safe retry!`
              : demo.reply;
      isDemo = true;
      sendEvent('token', { delta: replyText });
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
Respond in ${langMeta.name} (${langMeta.nativeName}). ${activeStreamRule}`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...compressTutorHistory(history, 4),
        { role: 'user', content: cleanMsg },
      ];

      const streamed = await streamTutorText({
        messages: chatMessages,
        onToken: (delta) => sendEvent('token', { delta }),
      });
      replyText = streamed.content;
    }

    const assistantMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'assistant',
      content: replyText,
      language: langMeta.code,
      isDemo,
    });
    await store.recordDailyActivity(req.sessionId, { minutes: 2 });
    sendEvent('done', { userMessage: userMsg, assistantMessage: assistantMsg, isDemo });
    res.end();
  } catch (err) {
    if (!res.headersSent) return handleApiError(res, err);
    res.write(`event: error\ndata: ${JSON.stringify({ error: err.message || 'Stream error' })}\n\n`);
    res.end();
  }
});

router.post('/tutor/snap', tutorLimiter, handleImageUpload, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a PNG, JPEG, or WebP image.' });
    }
    const { courseId, lessonId = null, question = 'Explain this and check my work.', language = 'en-IN' } = req.body || {};
    if (!isValidId(courseId)) return res.status(400).json({ error: 'Valid courseId is required.' });
    if (!isSupportedLanguage(language)) return res.status(400).json({ error: 'Unsupported language code.' });

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const langMeta = getLanguageMeta(language);
    const cleanQ = String(question || 'Explain this and check my work.').slice(0, 500);
    const base64 = req.file.buffer.toString('base64');

    const result = await analyzeImageWithGemini({
      imageBase64: base64,
      mimeType: req.file.mimetype,
      question: cleanQ,
      skill: course.skill,
      languageName: `${langMeta.name} (${langMeta.nativeName})`,
    });

    const userMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'user',
      content: `[Snap & Learn Image] ${cleanQ}`,
      language: langMeta.code,
    });
    const assistantMsg = await store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'assistant',
      content: result.feedback,
      language: langMeta.code,
      isDemo: false,
    });
    await store.recordDailyActivity(req.sessionId, { minutes: 3 });

    res.json({ userMessage: userMsg, assistantMessage: assistantMsg, model: result.model });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/quiz/generate', quizGenLimiter, aiIdempotency, async (req, res) => {
  try {
    const { courseId, lessonIds = [], language = 'en-IN', numQuestions = 4 } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (!Array.isArray(lessonIds) || lessonIds.length > 20) {
      return res.status(400).json({ error: 'Invalid lessonIds selection.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const allLessons = course.modules.flatMap((m) => m.lessons);
    const validIds = new Set(lessonIds.filter((id) => isValidId(id)));
    const selectedLessons = validIds.size
      ? allLessons.filter((l) => validIds.has(l.id))
      : allLessons.slice(0, 3);

    const langMeta = getLanguageMeta(language);
    const count = Math.min(6, Math.max(3, Math.round(Number(numQuestions) || 4)));
    const quizCacheKey = buildQuizCacheKey({
      skill: course.skill,
      level: course.level,
      language: langMeta.code,
      lessonTitle: selectedLessons.map((l) => l.title).join('|'),
      questionCount: count,
    });

    let quiz;
    let cachedQuiz = false;
    if (!isAnyLlmConfigured()) {
      quiz = buildDemoQuiz({ course, lessons: selectedLessons, language: langMeta.name });
    } else {
      const hit = !req.body?.force ? await cacheGet(quizCacheKey) : null;
      if (hit) {
        quiz = { ...hit, cached: true };
        cachedQuiz = true;
      } else {
        const lessonContext = selectedLessons.map((l) => `- ${l.title}: ${l.summary}`).join('\n');
        const systemPrompt = `You are SkillSaathi's assessment designer. Create a ${count}-question multiple-choice quiz testing real understanding (not trivia).
Return ONLY valid JSON:
{
  "title": "Quiz Title",
  "questions": [
    {
      "question": "Clear scenario or concept question",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "Why the right answer works and why common wrong options fail"
    }
  ]
}
Write in ${langMeta.name} (${langMeta.nativeName}), matching ${course.level} difficulty.`;

        const { data: parsed } = await coalesceInFlight(`quiz:${quizCacheKey}`, () =>
          generateStructuredJson({
            sarvamModel: config.models.curriculum,
            temperature: 0.45,
            maxTokens: 1600,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: `Skill: ${course.skill} (${course.level})\nLessons covered:\n${lessonContext}`,
              },
            ],
          })
        );

        quiz = { ...parsed, isDemo: false };
        await cacheSet(quizCacheKey, quiz, 60 * 60 * 24 * 7);
      }
    }

    if (req.userId && !cachedQuiz) {
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    res.json({ quiz, cached: cachedQuiz });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/quiz/submit', async (req, res) => {
  try {
    const { courseId, title, questions, answers, language = 'en-IN' } = req.body || {};
    if (!isValidId(courseId) || !Array.isArray(questions) || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'Invalid quiz submission payload.' });
    }
    if (questions.length === 0 || questions.length > 20 || answers.length !== questions.length) {
      return res.status(400).json({ error: 'Questions and answers counts must match (1–20).' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    if (req.userId) {
      const ent = store.getUserEntitlements(req.userId);
      if (ent.usage.activeQuests >= ent.limits.maxActiveQuests) {
        return res.status(403).json({
          error: `Your ${ent.label} plan allows up to ${ent.limits.maxActiveQuests} active quests. Upgrade to Pro for unlimited quests.`,
          code: 'PlanLimitReached',
        });
      }
      store.incrementUserUsage(req.userId, { aiCalls: 1 });
    }

    const course = await store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    let score = 0;
    const review = questions.map((q, idx) => {
      const selected = Number.isInteger(answers[idx]) ? answers[idx] : -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return { ...q, selectedIndex: selected, isCorrect };
    });

    const total = questions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    const attempt = await store.saveQuizAttempt(req.sessionId, {
      courseId,
      title: String(title || 'Checkpoint Quiz').slice(0, 120),
      questions,
      answers,
      score,
      total,
      percentage,
      language,
    });

    res.json({ attempt, review, state: await store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/stt', sttLimiter, handleUpload, async (req, res) => {
  try {
    if (!req.file || req.file.size < 100) {
      return res.status(400).json({ error: 'Valid audio file is required.' });
    }
    const languageCode = req.body?.languageCode || 'unknown';
    const mode = req.body?.mode || 'transcribe';

    if (languageCode !== 'unknown' && !isSupportedLanguage(languageCode)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    if (!ALLOWED_STT_MODES.has(mode)) {
      return res.status(400).json({ error: 'Invalid transcription mode.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Saaras Speech-to-Text requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const result = await transcribeAudio({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      filename: 'recording.webm',
      languageCode,
      mode,
    });
    recordSttUsage(req.file.buffer.length);

    res.json({ ...result, isDemo: false, model: config.models.stt });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/tts', ttsLimiter, async (req, res) => {
  try {
    const { text, languageCode = 'en-IN', speaker, pace = 1.0 } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim() || text.length > 10_000) {
      return res.status(400).json({ error: 'Text for speech synthesis must be 1–10,000 characters.' });
    }
    if (!isSupportedLanguage(languageCode)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    if (speaker !== undefined && (typeof speaker !== 'string' || !/^[a-z0-9_]{2,50}$/i.test(speaker))) {
      return res.status(400).json({ error: 'Invalid speaker identifier.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Bulbul Text-to-Speech requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const ttsKey = buildTtsCacheKey({ text, languageCode, speaker, pace });
    const cachedTts = await cacheGet(ttsKey);
    if (cachedTts) {
      return res.json({ ...cachedTts, isDemo: false, cached: true });
    }

    const result = await coalesceInFlight(`tts:${ttsKey}`, () =>
      synthesizeSpeech({
        text,
        languageCode,
        speaker,
        pace,
      })
    );
    recordTtsUsage(text.length);
    if (req.userId) {
      store.incrementUserUsage(req.userId, { ttsChars: text.length });
    }

    await cacheSet(ttsKey, result, 60 * 60 * 24 * 7);
    res.json({ ...result, isDemo: false, cached: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

export default router;
