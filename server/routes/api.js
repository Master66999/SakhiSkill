import express from 'express';
import multer from 'multer';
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
import {
  SarvamApiError,
  synthesizeSpeech,
  transcribeAudio,
} from '../services/sarvam.js';
import {
  analyzeImageWithGemini,
  generateStructuredJson,
  generateTextWithFallback,
  isAnyLlmConfigured,
  streamTutorText,
} from '../services/aiProvider.js';
import {
  buildLessonCacheKey,
  buildTtsCacheKey,
  cacheGet,
  cacheSet,
} from '../services/redis.js';
import { searchGroundingContext } from '../services/tavily.js';
import { isSupabaseConfigured } from '../db/supabaseStore.js';
import {
  buildDemoCourse,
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

router.post('/courses/generate', courseGenLimiter, async (req, res) => {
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

router.post('/courses/:courseId/lessons/:lessonId/generate', lessonGenLimiter, async (req, res) => {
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

      const systemPrompt = `You are SkillSaathi, a warm, crystal-clear personal tutor. Create an interactive lesson.
Return ONLY valid JSON with this exact schema:
{
  "objectives": ["Concise objective 1", "Concise objective 2", "Concise objective 3"],
  "explanation": "Clear, structured multi-paragraph explanation in simple language tailored to ${course.level} learners, with real-world intuition.",
  "examples": [
    {
      "title": "Practical example title",
      "description": "What this shows and why it matters",
      "code": "Optional code/formula/worked steps snippet (empty string if non-technical)"
    }
  ],
  "keyTakeaways": ["string", "string", "string"],
  "exercise": {
    "prompt": "Hands-on exercise the learner can type an answer or snippet for",
    "hint": "Helpful nudge without giving away the answer"
  },
  "knowledgeCheck": [
    {
      "question": "Short concept check MCQ",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this option is correct"
    }
  ]
}
Include exactly 3 concise learning objectives, 3 key takeaways, 2 knowledgeCheck questions, and 1-2 rich practical examples.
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

      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.curriculum,
        temperature: 0.45,
        maxTokens: 2600,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });

      content = {
        ...parsed,
        sources: grounding.sources,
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
    const { courseId, lessonId = null, message, language = 'en-IN' } = req.body || {};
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

    if (!isAnyLlmConfigured()) {
      const demo = buildDemoTutorReply({
        message: cleanMsg,
        course,
        lesson: found?.lesson,
        language: langMeta.code,
      });
      replyText = demo.reply;
      isDemo = true;
      usedModel = demo.model;
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
Respond in ${langMeta.name} (${langMeta.nativeName}) using simple, clear explanations, practical real-world analogies, and concise code/examples when helpful. End with a short check-in question or suggested next thought when natural.`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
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
    const { courseId, lessonId = null, message, language = 'en-IN' } = req.body || {};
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

    if (!isAnyLlmConfigured()) {
      const demo = buildDemoTutorReply({
        message: cleanMsg,
        course,
        lesson: found?.lesson,
        language: langMeta.code,
      });
      replyText = demo.reply;
      isDemo = true;
      sendEvent('token', { delta: replyText });
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
Respond in ${langMeta.name} (${langMeta.nativeName}) using simple, clear explanations, practical real-world analogies, and concise code/examples when helpful.`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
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

router.post('/quiz/generate', quizGenLimiter, async (req, res) => {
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

    let quiz;
    if (!isAnyLlmConfigured()) {
      quiz = buildDemoQuiz({ course, lessons: selectedLessons, language: langMeta.name });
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

      const { data: parsed } = await generateStructuredJson({
        sarvamModel: config.models.curriculum,
        temperature: 0.45,
        maxTokens: 1800,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Skill: ${course.skill} (${course.level})\nLessons covered:\n${lessonContext}` },
        ],
      });

      quiz = { ...parsed, isDemo: false };
    }

    res.json({ quiz });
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

    const result = await synthesizeSpeech({
      text,
      languageCode,
      speaker,
      pace,
    });

    await cacheSet(ttsKey, result, 60 * 60 * 24 * 7);
    res.json({ ...result, isDemo: false, cached: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

export default router;
