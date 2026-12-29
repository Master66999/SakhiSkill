import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import * as sbStore from './supabaseStore.js';

let supabaseDisabledReason = null;

async function trySupabase(sbCall, sqliteFallback) {
  if (sbStore.isSupabaseConfigured() && !supabaseDisabledReason) {
    try {
      return await sbCall();
    } catch (err) {
      const msg = String(err?.message || '');
      if (
        err?.name === 'TimeoutError' ||
        err?.name === 'AbortError' ||
        msg.includes('fetch failed') ||
        msg.includes('Invalid API key') ||
        msg.includes('ENOTFOUND') ||
        msg.includes('timed out')
      ) {
        supabaseDisabledReason = msg;
        console.warn(`[Store] Supabase unavailable (${msg}); falling back to local SQLite.`);
      } else {
        throw err;
      }
    }
  }
  return sqliteFallback();
}

fs.mkdirSync(config.dataDir, { recursive: true });
const dbPath = path.join(config.dataDir, 'skillsaathi.db');
const db = new DatabaseSync(dbPath);

function tableHasColumn(tableName, columnName) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.length === 0 || cols.some((c) => c.name === columnName);
}

// Migrate legacy single-user tables without session_id cleanly so no pre-hardening data leaks across sessions
const legacyTables = [
  'courses',
  'lesson_contents',
  'lesson_progress',
  'quiz_attempts',
  'tutor_messages',
  'daily_logs',
];
if (legacyTables.some((t) => !tableHasColumn(t, 'session_id'))) {
  db.exec(`
    DROP TABLE IF EXISTS lesson_contents;
    DROP TABLE IF EXISTS lesson_progress;
    DROP TABLE IF EXISTS quiz_attempts;
    DROP TABLE IF EXISTS tutor_messages;
    DROP TABLE IF EXISTS daily_logs;
    DROP TABLE IF EXISTS courses;
  `);
}

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    skill TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    level TEXT NOT NULL,
    goal TEXT NOT NULL,
    daily_minutes INTEGER NOT NULL,
    language TEXT NOT NULL,
    estimated_weeks INTEGER NOT NULL DEFAULT 3,
    modules_json TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_courses_session ON courses(session_id, created_at);

  CREATE TABLE IF NOT EXISTS lesson_contents (
    lesson_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    content_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_lesson_contents_session ON lesson_contents(session_id, course_id);

  CREATE TABLE IF NOT EXISTS lesson_progress (
    lesson_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    exercise_submission TEXT,
    exercise_feedback TEXT,
    knowledge_score INTEGER,
    ease_factor REAL NOT NULL DEFAULT 2.5,
    interval_days INTEGER NOT NULL DEFAULT 1,
    next_review_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_lesson_progress_session ON lesson_progress(session_id, course_id);

  CREATE TABLE IF NOT EXISTS quiz_attempts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    title TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    answers_json TEXT NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    percentage INTEGER NOT NULL,
    language TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_quiz_attempts_session ON quiz_attempts(session_id, created_at);

  CREATE TABLE IF NOT EXISTS tutor_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    lesson_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    language TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tutor_messages_session ON tutor_messages(session_id, course_id, created_at);

  CREATE TABLE IF NOT EXISTS daily_logs (
    session_id TEXT NOT NULL,
    date TEXT NOT NULL,
    minutes_studied INTEGER NOT NULL DEFAULT 0,
    lessons_completed INTEGER NOT NULL DEFAULT 0,
    quizzes_taken INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, date)
  );

  CREATE TABLE IF NOT EXISTS lesson_feedback (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    lesson_id TEXT NOT NULL,
    rating TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en-IN',
    plan TEXT NOT NULL DEFAULT 'free',
    role TEXT NOT NULL DEFAULT 'learner',
    org_id TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

  CREATE TABLE IF NOT EXISTS user_usage (
    user_id TEXT NOT NULL,
    date TEXT NOT NULL,
    ai_calls INTEGER NOT NULL DEFAULT 0,
    tts_chars INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, date)
  );

  CREATE TABLE IF NOT EXISTS certificates (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    course_title TEXT NOT NULL,
    skill TEXT NOT NULL,
    language TEXT NOT NULL,
    issued_at TEXT NOT NULL,
    UNIQUE (user_id, course_id)
  );
  CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id, issued_at);

  CREATE TABLE IF NOT EXISTS analytics_events (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    event_name TEXT NOT NULL,
    metadata_json TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_analytics_event_name ON analytics_events(event_name, created_at);

  CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role_title TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    language TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    turns_json TEXT NOT NULL,
    overall_score INTEGER,
    verdict TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    created_at TEXT NOT NULL,
    completed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_interviews_session ON interview_sessions(session_id, created_at);

  CREATE TABLE IF NOT EXISTS practice_submissions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    course_id TEXT,
    code TEXT NOT NULL,
    passed_count INTEGER NOT NULL,
    total_count INTEGER NOT NULL,
    all_passed INTEGER NOT NULL DEFAULT 0,
    submitted_at TEXT NOT NULL,
    UNIQUE (session_id, problem_id)
  );
  CREATE INDEX IF NOT EXISTS idx_practice_session ON practice_submissions(session_id, all_passed);

  CREATE TABLE IF NOT EXISTS aptitude_attempts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    category TEXT NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    percentage INTEGER NOT NULL,
    time_taken_seconds INTEGER NOT NULL DEFAULT 0,
    section_breakdown_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_aptitude_session ON aptitude_attempts(session_id, created_at);
`);

for (const colSql of [
  `ALTER TABLE lesson_progress ADD COLUMN ease_factor REAL NOT NULL DEFAULT 2.5`,
  `ALTER TABLE lesson_progress ADD COLUMN interval_days INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE lesson_progress ADD COLUMN next_review_at TEXT`,
  `ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'`,
  `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'learner'`,
  `ALTER TABLE users ADD COLUMN org_id TEXT`,
  `ALTER TABLE users ADD COLUMN bio TEXT`,
  `ALTER TABLE users ADD COLUMN daily_goal_minutes INTEGER NOT NULL DEFAULT 20`,
  `ALTER TABLE users ADD COLUMN avatar_color TEXT NOT NULL DEFAULT '#FFD23F'`,
  `ALTER TABLE users ADD COLUMN preferences_json TEXT`,
  `ALTER TABLE interview_sessions ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 30`,
  `ALTER TABLE interview_sessions ADD COLUMN adaptive INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE interview_sessions ADD COLUMN max_questions INTEGER NOT NULL DEFAULT 8`,
]) {
  try {
    db.exec(colSql);
  } catch {
    // Column already exists
  }
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

export function normalizeModules(courseId, rawModules) {
  return (rawModules || []).map((mod, mIdx) => {
    const modId = `${courseId}_m${mIdx + 1}`;
    const lessons = (mod.lessons || []).map((lesson, lIdx) => ({
      id: `${modId}_l${lIdx + 1}`,
      title: String(lesson.title || `Lesson ${lIdx + 1}`).slice(0, 160),
      summary: String(lesson.summary || '').slice(0, 400),
      durationMinutes: Math.min(120, Math.max(5, Number(lesson.durationMinutes) || 15)),
    }));
    return {
      id: modId,
      title: String(mod.title || `Module ${mIdx + 1}`).slice(0, 160),
      milestone: String(mod.milestone || '').slice(0, 300),
      lessons,
    };
  });
}

export async function createCourse(
  sessionId,
  payload
) {
  return trySupabase(
    () => sbStore.createCourse(sessionId, payload),
    () => {
  const { skill, title, subtitle, level, goal, dailyMinutes, language, estimatedWeeks, modules, isDemo } = payload;
  const id = uid('course');
  const normalizedModules = normalizeModules(id, modules);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO courses (id, session_id, skill, title, subtitle, level, goal, daily_minutes, language, estimated_weeks, modules_json, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    skill,
    title,
    subtitle,
    level,
    goal,
    dailyMinutes,
    language,
    estimatedWeeks || 3,
    JSON.stringify(normalizedModules),
    isDemo ? 1 : 0,
    createdAt
  );

  return getCourseById(sessionId, id);
    }
  );
}

export async function getCourseById(sessionId, courseId) {
  return trySupabase(
    () => sbStore.getCourseById(sessionId, courseId),
    () => {
  const row = db
    .prepare(`SELECT * FROM courses WHERE id = ? AND session_id = ?`)
    .get(courseId, sessionId);
  if (!row) return null;
  return {
    id: row.id,
    skill: row.skill,
    title: row.title,
    subtitle: row.subtitle,
    level: row.level,
    goal: row.goal,
    dailyMinutes: row.daily_minutes,
    language: row.language,
    estimatedWeeks: row.estimated_weeks,
    modules: JSON.parse(row.modules_json),
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
    }
  );
}

export async function deleteCourse(sessionId, courseId) {
  return trySupabase(
    () => sbStore.deleteCourse(sessionId, courseId),
    async () => {
  const existing = await getCourseById(sessionId, courseId);
  if (!existing) return false;

  db.prepare(`DELETE FROM lesson_contents WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM lesson_progress WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM quiz_attempts WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM tutor_messages WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  const res = db.prepare(`DELETE FROM courses WHERE id = ? AND session_id = ?`).run(courseId, sessionId);
  return res.changes > 0;
    }
  );
}

export function findLessonInCourse(course, lessonId) {
  for (const mod of course.modules) {
    const found = mod.lessons.find((l) => l.id === lessonId);
    if (found) return { module: mod, lesson: found };
  }
  return null;
}

export async function getLessonContent(sessionId, lessonId) {
  return trySupabase(
    () => sbStore.getLessonContent(sessionId, lessonId),
    () => {
  const row = db
    .prepare(`SELECT content_json FROM lesson_contents WHERE lesson_id = ? AND session_id = ?`)
    .get(lessonId, sessionId);
  return row ? JSON.parse(row.content_json) : null;
    }
  );
}

export async function saveLessonContent(sessionId, courseId, lessonId, content) {
  return trySupabase(
    () => sbStore.saveLessonContent(sessionId, courseId, lessonId, content),
    () => {
  db.prepare(
    `INSERT INTO lesson_contents (lesson_id, session_id, course_id, content_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at
     WHERE lesson_contents.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, JSON.stringify(content), new Date().toISOString());
    }
  );
}

export async function recordDailyActivity(sessionId, payload) {
  return trySupabase(
    () => sbStore.recordDailyActivity(sessionId, payload),
    () => {
  const { minutes = 0, lessonsCompleted = 0, quizzesTaken = 0 } = payload;
  const today = todayIsoDate();
  db.prepare(
    `INSERT INTO daily_logs (session_id, date, minutes_studied, lessons_completed, quizzes_taken)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(session_id, date) DO UPDATE SET
       minutes_studied = daily_logs.minutes_studied + excluded.minutes_studied,
       lessons_completed = daily_logs.lessons_completed + excluded.lessons_completed,
       quizzes_taken = daily_logs.quizzes_taken + excluded.quizzes_taken`
  ).run(sessionId, today, minutes, lessonsCompleted, quizzesTaken);
    }
  );
}

export async function markLessonComplete(sessionId, courseId, lessonId, durationMinutes = 15, knowledgeScore = null) {
  return trySupabase(
    () => sbStore.markLessonComplete(sessionId, courseId, lessonId, durationMinutes, knowledgeScore),
    async () => {
  const existing = db
    .prepare(`SELECT completed FROM lesson_progress WHERE lesson_id = ? AND session_id = ?`)
    .get(lessonId, sessionId);
  const alreadyDone = Boolean(existing?.completed);
  const nextReview = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, session_id, course_id, completed, completed_at, knowledge_score, next_review_at)
     VALUES (?, ?, ?, 1, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       completed = 1,
       completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
       knowledge_score = COALESCE(excluded.knowledge_score, lesson_progress.knowledge_score),
       next_review_at = COALESCE(lesson_progress.next_review_at, excluded.next_review_at)
     WHERE lesson_progress.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, new Date().toISOString(), knowledgeScore, nextReview);

  if (!alreadyDone) {
    await recordDailyActivity(sessionId, { minutes: durationMinutes, lessonsCompleted: 1 });
  }
    }
  );
}

export async function updateSpacedRepetition(sessionId, courseId, lessonId, quality) {
  return trySupabase(
    () => sbStore.updateSpacedRepetition(sessionId, courseId, lessonId, quality),
    () => {
  const existing = db
    .prepare(`SELECT ease_factor, interval_days, completed_at FROM lesson_progress WHERE lesson_id = ? AND session_id = ?`)
    .get(lessonId, sessionId);

  const q = Math.min(5, Math.max(1, Number(quality) || 3));
  let ease = existing?.ease_factor ?? 2.5;
  let interval = existing?.interval_days ?? 1;
  if (q < 3) interval = 1;
  else if (interval <= 1) interval = 3;
  else interval = Math.round(interval * ease);

  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const nextReviewAt = new Date(Date.now() + interval * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, session_id, course_id, completed, completed_at, ease_factor, interval_days, next_review_at)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       ease_factor = excluded.ease_factor,
       interval_days = excluded.interval_days,
       next_review_at = excluded.next_review_at
     WHERE lesson_progress.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, existing?.completed_at || new Date().toISOString(), Number(ease.toFixed(2)), interval, nextReviewAt);

  return { easeFactor: Number(ease.toFixed(2)), intervalDays: interval, nextReviewAt };
    }
  );
}

export async function saveLessonFeedback(sessionId, { courseId, lessonId, rating, note = '' }) {
  return trySupabase(
    () => sbStore.saveLessonFeedback(sessionId, { courseId, lessonId, rating, note }),
    () => {
  const id = uid('fb');
  db.prepare(
    `INSERT INTO lesson_feedback (id, session_id, course_id, lesson_id, rating, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, sessionId, courseId, lessonId, rating, String(note || '').slice(0, 500), new Date().toISOString());
  return { id, courseId, lessonId, rating };
    }
  );
}

export async function saveExerciseFeedback(sessionId, courseId, lessonId, submission, feedback) {
  return trySupabase(
    () => sbStore.saveExerciseFeedback(sessionId, courseId, lessonId, submission, feedback),
    () => {
  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, session_id, course_id, completed, exercise_submission, exercise_feedback)
     VALUES (?, ?, ?, 0, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       exercise_submission = excluded.exercise_submission,
       exercise_feedback = excluded.exercise_feedback
     WHERE lesson_progress.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, submission, feedback);
    }
  );
}

export async function saveQuizAttempt(
  sessionId,
  payload
) {
  return trySupabase(
    () => sbStore.saveQuizAttempt(sessionId, payload),
    async () => {
  const { courseId, title, questions, answers, score, total, percentage, language } = payload;
  const id = uid('quiz');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO quiz_attempts (id, session_id, course_id, title, questions_json, answers_json, score, total, percentage, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    courseId,
    title,
    JSON.stringify(questions),
    JSON.stringify(answers),
    score,
    total,
    percentage,
    language,
    createdAt
  );

  await recordDailyActivity(sessionId, { minutes: 5, quizzesTaken: 1 });
  return { id, courseId, title, questions, answers, score, total, percentage, language, createdAt };
    }
  );
}

export async function addTutorMessage(
  sessionId,
  payload
) {
  return trySupabase(
    () => sbStore.addTutorMessage(sessionId, payload),
    () => {
  const { courseId, lessonId = null, role, content, language, isDemo = false } = payload;
  const id = uid('msg');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO tutor_messages (id, session_id, course_id, lesson_id, role, content, language, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, sessionId, courseId, lessonId, role, content, language, isDemo ? 1 : 0, createdAt);
  return { id, courseId, lessonId, role, content, language, isDemo: Boolean(isDemo), createdAt };
    }
  );
}

export async function getTutorMessages(sessionId, courseId, limit = 30) {
  return trySupabase(
    () => sbStore.getTutorMessages(sessionId, courseId, limit),
    () => {
  return db
    .prepare(
      `SELECT * FROM tutor_messages WHERE session_id = ? AND course_id = ? ORDER BY created_at ASC LIMIT ?`
    )
    .all(sessionId, courseId, limit)
    .map((row) => ({
      id: row.id,
      courseId: row.course_id,
      lessonId: row.lesson_id,
      role: row.role,
      content: row.content,
      language: row.language,
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    }));
    }
  );
}

function calculateStreak(dailyLogs) {
  if (!dailyLogs.length) return 0;
  const activeDates = new Set(
    dailyLogs
      .filter((d) => d.minutes_studied > 0 || d.lessons_completed > 0 || d.quizzes_taken > 0)
      .map((d) => d.date)
  );
  let streak = 0;
  const cursor = new Date();
  const todayStr = cursor.toISOString().slice(0, 10);

  if (!activeDates.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if (!activeDates.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export async function getAppState(sessionId) {
  return trySupabase(
    () => sbStore.getAppState(sessionId),
    () => {
  const courses = db
    .prepare(`SELECT * FROM courses WHERE session_id = ? ORDER BY created_at DESC`)
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      skill: row.skill,
      title: row.title,
      subtitle: row.subtitle,
      level: row.level,
      goal: row.goal,
      dailyMinutes: row.daily_minutes,
      language: row.language,
      estimatedWeeks: row.estimated_weeks,
      modules: JSON.parse(row.modules_json),
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    }));

  const progressRows = db
    .prepare(`SELECT * FROM lesson_progress WHERE session_id = ?`)
    .all(sessionId);
  const lessonProgress = {};
  for (const row of progressRows) {
    lessonProgress[row.lesson_id] = {
      lessonId: row.lesson_id,
      courseId: row.course_id,
      completed: Boolean(row.completed),
      completedAt: row.completed_at,
      exerciseSubmission: row.exercise_submission,
      exerciseFeedback: row.exercise_feedback,
      knowledgeScore: row.knowledge_score,
      easeFactor: row.ease_factor,
      intervalDays: row.interval_days,
      nextReviewAt: row.next_review_at,
    };
  }

  const contentRows = db
    .prepare(`SELECT lesson_id, content_json FROM lesson_contents WHERE session_id = ?`)
    .all(sessionId);
  const lessonContents = {};
  for (const row of contentRows) {
    lessonContents[row.lesson_id] = JSON.parse(row.content_json);
  }

  const quizAttempts = db
    .prepare(`SELECT * FROM quiz_attempts WHERE session_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      questions: JSON.parse(row.questions_json),
      answers: JSON.parse(row.answers_json),
      score: row.score,
      total: row.total,
      percentage: row.percentage,
      language: row.language,
      createdAt: row.created_at,
    }));

  const tutorRows = db
    .prepare(`SELECT * FROM tutor_messages WHERE session_id = ? ORDER BY created_at ASC`)
    .all(sessionId);
  const tutorByCourse = {};
  for (const row of tutorRows) {
    if (!tutorByCourse[row.course_id]) tutorByCourse[row.course_id] = [];
    tutorByCourse[row.course_id].push({
      id: row.id,
      courseId: row.course_id,
      lessonId: row.lesson_id,
      role: row.role,
      content: row.content,
      language: row.language,
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    });
  }

  const dailyLogs = db
    .prepare(`SELECT * FROM daily_logs WHERE session_id = ? ORDER BY date DESC LIMIT 30`)
    .all(sessionId);
  const todayStr = todayIsoDate();
  const todayLog = dailyLogs.find((d) => d.date === todayStr) || {
    date: todayStr,
    minutes_studied: 0,
    lessons_completed: 0,
    quizzes_taken: 0,
  };

  const totalLessons = courses.reduce(
    (sum, c) => sum + c.modules.reduce((mSum, m) => mSum + m.lessons.length, 0),
    0
  );
  const completedLessons = Object.values(lessonProgress).filter((p) => p.completed).length;
  const overallProgress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const avgQuizScore = quizAttempts.length
    ? Math.round(quizAttempts.reduce((sum, q) => sum + q.percentage, 0) / quizAttempts.length)
    : 0;
  const streak = calculateStreak(dailyLogs);

  const dailyGoalMinutes = courses[0]?.dailyMinutes || 30;
  const hasHighQuiz = quizAttempts.some((q) => q.percentage >= 80);
  const hasCompletedCourse = courses.some((c) => {
    const ids = c.modules.flatMap((m) => m.lessons.map((l) => l.id));
    return ids.length > 0 && ids.every((id) => lessonProgress[id]?.completed);
  });

  const achievements = [
    {
      id: 'first_path',
      title: 'Pathfinder',
      description: 'Created your first personalised roadmap',
      unlocked: courses.length >= 1,
    },
    {
      id: 'first_lesson',
      title: 'First Milestone',
      description: 'Completed your first interactive lesson',
      unlocked: completedLessons >= 1,
    },
    {
      id: 'quiz_ace',
      title: 'Sharp Recall',
      description: 'Scored 80%+ on an AI checkpoint quiz',
      unlocked: hasHighQuiz,
    },
    {
      id: 'daily_habit',
      title: 'Daily Momentum',
      description: 'Hit your daily study goal or 2-day streak',
      unlocked: todayLog.minutes_studied >= dailyGoalMinutes || streak >= 2,
    },
    {
      id: 'course_graduate',
      title: 'Skill Finisher',
      description: 'Completed every lesson in a course',
      unlocked: hasCompletedCourse,
    },
  ];

  const nowIso = new Date().toISOString();
  const dueReviews = Object.values(lessonProgress).filter(
    (p) => p.completed && (!p.nextReviewAt || p.nextReviewAt <= nowIso)
  );

  return {
    courses,
    lessonProgress,
    lessonContents,
    quizAttempts,
    tutorByCourse,
    dueReviews,
    stats: {
      totalCourses: courses.length,
      totalLessons,
      completedLessons,
      overallProgress,
      avgQuizScore,
      quizzesTaken: quizAttempts.length,
      streak,
      todayMinutes: todayLog.minutes_studied,
      dailyGoalMinutes,
      dueReviewCount: dueReviews.length,
    },
    achievements,
  };
    }
  );
}

/**
 * Check SQLite (and Supabase fallback status) for readiness probes.
 */
export async function checkStoreHealth() {
  let sqliteOk = false;
  let sqliteError = null;
  try {
    const row = db.prepare('SELECT 1 AS ok').get();
    sqliteOk = row?.ok === 1;
  } catch (err) {
    sqliteError = err.message;
  }

  return {
    ok: sqliteOk,
    sqlite: { ok: sqliteOk, ...(sqliteError ? { error: sqliteError } : {}) },
    supabase: {
      configured: sbStore.isSupabaseConfigured(),
      degraded: Boolean(supabaseDisabledReason),
      ...(supabaseDisabledReason ? { reason: supabaseDisabledReason } : {}),
    },
  };
}

/**
 * Flush WAL and close the SQLite handle cleanly during graceful shutdown.
 */
export function closeDb() {
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // Ignore checkpoint errors if DB is already closing or read-only
  }
  try {
    db.close();
  } catch {
    // Ignore if already closed
  }
}

function hashPassword(password, saltHex = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), saltHex, 64).toString('hex');
  return `${saltHex}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [saltHex, expectedHex] = String(storedHash || '').split(':');
  if (!saltHex || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(String(password), saltHex, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function toPublicUser(row) {
  if (!row) return null;
  let preferences = { defaultTutorMode: 'standard', autoSpeak: false, streakReminders: true, weeklyDigest: true };
  if (row.preferences_json) {
    try {
      preferences = { ...preferences, ...JSON.parse(row.preferences_json) };
    } catch {
      // Ignore malformed JSON
    }
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    preferredLanguage: row.preferred_language || 'en-IN',
    plan: row.plan || 'free',
    role: row.role || 'learner',
    orgId: row.org_id || null,
    bio: row.bio || '',
    dailyGoalMinutes: Number(row.daily_goal_minutes || 20),
    avatarColor: row.avatar_color || '#FFD23F',
    preferences,
    createdAt: row.created_at,
  };
}

export const PLAN_ENTITLEMENTS = {
  free: {
    label: 'Free Starter',
    maxActiveQuests: 3,
    dailyAiCalls: 25,
    dailyTtsChars: 15_000,
    certificatesEnabled: true,
  },
  pro: {
    label: 'SkillSaathi Pro',
    maxActiveQuests: 50,
    dailyAiCalls: 500,
    dailyTtsChars: 250_000,
    certificatesEnabled: true,
  },
  enterprise: {
    label: 'Enterprise Team',
    maxActiveQuests: 500,
    dailyAiCalls: 5_000,
    dailyTtsChars: 2_000_000,
    certificatesEnabled: true,
  },
};

export function createUser({ name, email, password, preferredLanguage = 'en-IN', role = 'learner', plan = 'free' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    const err = new Error('An account with this email already exists.');
    err.status = 409;
    err.name = 'EmailExists';
    throw err;
  }

  const id = `usr_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const safePlan = PLAN_ENTITLEMENTS[plan] ? plan : 'free';
  const safeRole = role === 'admin' ? 'admin' : 'learner';

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, preferred_language, plan, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, String(name).trim(), normalizedEmail, passwordHash, preferredLanguage, safePlan, safeRole, createdAt);

  return {
    id,
    name: String(name).trim(),
    email: normalizedEmail,
    preferredLanguage,
    plan: safePlan,
    role: safeRole,
    orgId: null,
    createdAt,
  };
}

export function authenticateUser({ email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return null;
  }
  return toPublicUser(row);
}

export function getUserById(userId) {
  if (!userId) return null;
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return toPublicUser(row);
}

export function migrateSessionData(fromSessionId, toUserId) {
  if (!fromSessionId || !toUserId || fromSessionId === toUserId) return;
  for (const table of [
    'courses',
    'lesson_contents',
    'lesson_progress',
    'quiz_attempts',
    'tutor_messages',
    'lesson_feedback',
  ]) {
    db.prepare(`UPDATE ${table} SET session_id = ? WHERE session_id = ?`).run(
      toUserId,
      fromSessionId
    );
  }
  const logs = db.prepare('SELECT * FROM daily_logs WHERE session_id = ?').all(fromSessionId);
  for (const log of logs) {
    db.prepare(
      `INSERT INTO daily_logs (session_id, date, minutes_studied, lessons_completed, quizzes_taken)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(session_id, date) DO UPDATE SET
         minutes_studied = daily_logs.minutes_studied + excluded.minutes_studied,
         lessons_completed = daily_logs.lessons_completed + excluded.lessons_completed,
         quizzes_taken = daily_logs.quizzes_taken + excluded.quizzes_taken`
    ).run(toUserId, log.date, log.minutes_studied, log.lessons_completed, log.quizzes_taken);
  }
  db.prepare('DELETE FROM daily_logs WHERE session_id = ?').run(fromSessionId);
}

export function getUserEntitlements(userId) {
  const user = getUserById(userId);
  const plan = user?.plan && PLAN_ENTITLEMENTS[user.plan] ? user.plan : 'free';
  const limits = PLAN_ENTITLEMENTS[plan];
  const today = todayIsoDate();

  const usageRow = db
    .prepare('SELECT ai_calls, tts_chars FROM user_usage WHERE user_id = ? AND date = ?')
    .get(userId, today) || { ai_calls: 0, tts_chars: 0 };

  const courseCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM courses WHERE session_id = ?')
    .get(userId) || { count: 0 };

  return {
    plan,
    label: limits.label,
    limits,
    usage: {
      date: today,
      activeQuests: Number(courseCountRow.count || 0),
      aiCallsToday: Number(usageRow.ai_calls || 0),
      ttsCharsToday: Number(usageRow.tts_chars || 0),
    },
  };
}

export function incrementUserUsage(userId, { aiCalls = 0, ttsChars = 0 } = {}) {
  if (!userId) return;
  const today = todayIsoDate();
  db.prepare(
    `INSERT INTO user_usage (user_id, date, ai_calls, tts_chars)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET
       ai_calls = user_usage.ai_calls + excluded.ai_calls,
       tts_chars = user_usage.tts_chars + excluded.tts_chars`
  ).run(userId, today, aiCalls, ttsChars);
}

export function updateUserPlan(userId, plan) {
  if (!PLAN_ENTITLEMENTS[plan]) {
    const err = new Error('Invalid plan tier.');
    err.status = 400;
    throw err;
  }
  db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, userId);
  return getUserById(userId);
}

export function updateUserRole(userId, role) {
  const safeRole = role === 'admin' ? 'admin' : 'learner';
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(safeRole, userId);
  return getUserById(userId);
}

export function updateUserProfile(
  userId,
  { name, bio, preferredLanguage, dailyGoalMinutes, avatarColor, preferences }
) {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!existing) {
    const err = new Error('User not found.');
    err.status = 404;
    throw err;
  }
  const nextName = name !== undefined ? String(name).trim().slice(0, 60) : existing.name;
  const nextBio = bio !== undefined ? String(bio).trim().slice(0, 240) : existing.bio || '';
  const nextLang = preferredLanguage || existing.preferred_language || 'en-IN';
  const nextGoal =
    dailyGoalMinutes !== undefined
      ? Math.min(180, Math.max(10, Math.round(Number(dailyGoalMinutes) || 20)))
      : Number(existing.daily_goal_minutes || 20);
  const nextColor = avatarColor || existing.avatar_color || '#FFD23F';
  const currentPrefs = toPublicUser(existing).preferences;
  const nextPrefs = preferences ? { ...currentPrefs, ...preferences } : currentPrefs;

  db.prepare(
    `UPDATE users
     SET name = ?, bio = ?, preferred_language = ?, daily_goal_minutes = ?, avatar_color = ?, preferences_json = ?
     WHERE id = ?`
  ).run(nextName, nextBio, nextLang, nextGoal, nextColor, JSON.stringify(nextPrefs), userId);

  return getUserById(userId);
}

export function changeUserPassword(userId, { currentPassword, newPassword }) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    const err = new Error('Current password is incorrect.');
    err.status = 401;
    err.name = 'InvalidCredentials';
    throw err;
  }
  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);
  return true;
}

export async function issueCertificate({ userId, courseId }) {
  const user = getUserById(userId);
  if (!user) {
    const err = new Error('User not found.');
    err.status = 404;
    throw err;
  }

  const existing = db
    .prepare('SELECT * FROM certificates WHERE user_id = ? AND course_id = ?')
    .get(userId, courseId);
  if (existing) {
    return {
      id: existing.id,
      userId: existing.user_id,
      courseId: existing.course_id,
      recipientName: existing.recipient_name,
      courseTitle: existing.course_title,
      skill: existing.skill,
      language: existing.language,
      issuedAt: existing.issued_at,
    };
  }

  const courseRow = db
    .prepare('SELECT * FROM courses WHERE id = ? AND session_id = ?')
    .get(courseId, userId);
  if (!courseRow) {
    const err = new Error('Course not found.');
    err.status = 404;
    throw err;
  }

  const course = {
    id: courseRow.id,
    title: courseRow.title,
    skill: courseRow.skill,
    language: courseRow.language,
    modules: JSON.parse(courseRow.modules_json || '[]'),
  };

  const allLessons = (course.modules || []).flatMap((m) => m.lessons || []);
  const progressRows = db
    .prepare('SELECT lesson_id, completed FROM lesson_progress WHERE session_id = ? AND course_id = ?')
    .all(userId, courseId);
  const completedSet = new Set(progressRows.filter((r) => r.completed).map((r) => r.lesson_id));
  const completedCount = allLessons.filter((l) => completedSet.has(l.id)).length;

  if (allLessons.length === 0 || completedCount < allLessons.length) {
    const err = new Error(
      `Complete all ${allLessons.length} lessons to unlock your certificate (${completedCount}/${allLessons.length} done).`
    );
    err.status = 400;
    err.name = 'CourseIncomplete';
    throw err;
  }

  const id = `cert_${crypto.randomUUID().slice(0, 12)}`;
  const issuedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO certificates (id, user_id, course_id, recipient_name, course_title, skill, language, issued_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, courseId, user.name, course.title, course.skill, course.language, issuedAt);

  return {
    id,
    userId,
    courseId,
    recipientName: user.name,
    courseTitle: course.title,
    skill: course.skill,
    language: course.language,
    issuedAt,
  };
}

export function listUserCertificates(userId) {
  return db
    .prepare('SELECT * FROM certificates WHERE user_id = ? ORDER BY issued_at DESC')
    .all(userId)
    .map((r) => ({
      id: r.id,
      userId: r.user_id,
      courseId: r.course_id,
      recipientName: r.recipient_name,
      courseTitle: r.course_title,
      skill: r.skill,
      language: r.language,
      issuedAt: r.issued_at,
    }));
}

export function getCertificateById(certId) {
  const r = db.prepare('SELECT * FROM certificates WHERE id = ?').get(certId);
  if (!r) return null;
  return {
    id: r.id,
    recipientName: r.recipient_name,
    courseTitle: r.course_title,
    skill: r.skill,
    language: r.language,
    issuedAt: r.issued_at,
    verified: true,
  };
}

export function trackEvent(userId, eventName, metadata = null) {
  try {
    db.prepare(
      `INSERT INTO analytics_events (id, user_id, event_name, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      uid('evt'),
      userId || null,
      String(eventName).slice(0, 80),
      metadata ? JSON.stringify(metadata) : null,
      new Date().toISOString()
    );
  } catch {
    // Non-blocking analytics
  }
}

export function exportUserData(userId) {
  const user = getUserById(userId);
  if (!user) return null;
  return {
    exportedAt: new Date().toISOString(),
    user,
    entitlements: getUserEntitlements(userId),
    courses: db.prepare('SELECT * FROM courses WHERE session_id = ?').all(userId),
    lessonProgress: db.prepare('SELECT * FROM lesson_progress WHERE session_id = ?').all(userId),
    quizAttempts: db.prepare('SELECT * FROM quiz_attempts WHERE session_id = ?').all(userId),
    certificates: listUserCertificates(userId),
    dailyLogs: db.prepare('SELECT * FROM daily_logs WHERE session_id = ?').all(userId),
  };
}

export function deleteUserAccount(userId) {
  if (!userId) return false;
  db.exec('BEGIN');
  try {
    for (const table of [
      'courses',
      'lesson_contents',
      'lesson_progress',
      'quiz_attempts',
      'tutor_messages',
      'daily_logs',
      'lesson_feedback',
    ]) {
      db.prepare(`DELETE FROM ${table} WHERE session_id = ?`).run(userId);
    }
    db.prepare('DELETE FROM user_usage WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM certificates WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM analytics_events WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAdminOverview() {
  const userRows = db.prepare('SELECT plan, COUNT(*) AS count FROM users GROUP BY plan').all();
  const byPlan = { free: 0, pro: 0, enterprise: 0 };
  let totalUsers = 0;
  for (const r of userRows) {
    const p = r.plan || 'free';
    byPlan[p] = (byPlan[p] || 0) + Number(r.count || 0);
    totalUsers += Number(r.count || 0);
  }

  const totalCourses = Number(db.prepare('SELECT COUNT(*) AS c FROM courses').get()?.c || 0);
  const completedLessons = Number(
    db.prepare('SELECT COUNT(*) AS c FROM lesson_progress WHERE completed = 1').get()?.c || 0
  );
  const totalCertificates = Number(
    db.prepare('SELECT COUNT(*) AS c FROM certificates').get()?.c || 0
  );
  const avgQuizScore = Math.round(
    Number(db.prepare('SELECT COALESCE(AVG(percentage), 0) AS avg FROM quiz_attempts').get()?.avg || 0)
  );

  const funnelRows = db
    .prepare('SELECT event_name, COUNT(*) AS count FROM analytics_events GROUP BY event_name')
    .all();
  const funnel = {};
  for (const r of funnelRows) {
    funnel[r.event_name] = Number(r.count || 0);
  }

  const feedbackRows = db
    .prepare('SELECT rating, COUNT(*) AS count FROM lesson_feedback GROUP BY rating')
    .all();
  const feedbackByRating = {};
  for (const r of feedbackRows) {
    feedbackByRating[r.rating] = Number(r.count || 0);
  }

  return {
    users: { total: totalUsers, byPlan },
    learning: { totalCourses, completedLessons, totalCertificates, avgQuizScore },
    funnel,
    aiQuality: {
      feedbackByRating,
      recentNotes: db
        .prepare('SELECT rating, note, created_at FROM lesson_feedback ORDER BY created_at DESC LIMIT 8')
        .all(),
    },
  };
}

function formatInterviewRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    roleTitle: row.role_title,
    difficulty: row.difficulty,
    language: row.language,
    durationMinutes: Number(row.duration_minutes || 30),
    adaptive: row.adaptive === undefined ? true : Boolean(row.adaptive),
    maxQuestions: Number(row.max_questions || 8),
    questions: JSON.parse(row.questions_json || '[]'),
    turns: JSON.parse(row.turns_json || '[]'),
    overallScore: row.overall_score,
    verdict: row.verdict || null,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

export function createInterviewSession(
  sessionId,
  { roleTitle, difficulty, language, questions, durationMinutes = 30, adaptive = true, maxQuestions = 8 }
) {
  const id = uid('intv');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO interview_sessions
      (id, session_id, role_title, difficulty, language, duration_minutes, adaptive, max_questions, questions_json, turns_json, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?)`
  ).run(
    id,
    sessionId,
    roleTitle,
    difficulty,
    language,
    Math.min(30, Math.max(5, Number(durationMinutes) || 30)),
    adaptive ? 1 : 0,
    Math.min(12, Math.max(1, Number(maxQuestions) || 8)),
    JSON.stringify(questions || []),
    JSON.stringify([]),
    createdAt
  );
  return getInterviewSession(sessionId, id);
}

export function getInterviewSession(sessionId, interviewId) {
  const row = db
    .prepare('SELECT * FROM interview_sessions WHERE id = ? AND session_id = ?')
    .get(interviewId, sessionId);
  return formatInterviewRow(row);
}

export function listInterviewSessions(sessionId) {
  return db
    .prepare('SELECT * FROM interview_sessions WHERE session_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(sessionId)
    .map(formatInterviewRow);
}

export function updateInterviewSession(
  sessionId,
  interviewId,
  {
    questions = null,
    turns,
    overallScore = null,
    verdict = null,
    status = 'in_progress',
    completedAt = null,
  }
) {
  if (questions) {
    db.prepare(
      `UPDATE interview_sessions
       SET questions_json = ?, turns_json = ?, overall_score = ?, verdict = ?, status = ?, completed_at = ?
       WHERE id = ? AND session_id = ?`
    ).run(
      JSON.stringify(questions),
      JSON.stringify(turns || []),
      overallScore,
      verdict,
      status,
      completedAt,
      interviewId,
      sessionId
    );
  } else {
    db.prepare(
      `UPDATE interview_sessions
       SET turns_json = ?, overall_score = ?, verdict = ?, status = ?, completed_at = ?
       WHERE id = ? AND session_id = ?`
    ).run(
      JSON.stringify(turns || []),
      overallScore,
      verdict,
      status,
      completedAt,
      interviewId,
      sessionId
    );
  }
  return getInterviewSession(sessionId, interviewId);
}

export function savePracticeSubmission(
  sessionId,
  { problemId, courseId = null, code, passedCount, totalCount, allPassed }
) {
  const submittedAt = new Date().toISOString();
  const id = uid('prac');
  db.prepare(
    `INSERT INTO practice_submissions
      (id, session_id, problem_id, course_id, code, passed_count, total_count, all_passed, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(session_id, problem_id) DO UPDATE SET
       code = excluded.code,
       passed_count = MAX(practice_submissions.passed_count, excluded.passed_count),
       total_count = excluded.total_count,
       all_passed = MAX(practice_submissions.all_passed, excluded.all_passed),
       submitted_at = excluded.submitted_at`
  ).run(
    id,
    sessionId,
    problemId,
    courseId,
    code,
    passedCount,
    totalCount,
    allPassed ? 1 : 0,
    submittedAt
  );
}

export function listPracticeSubmissions(sessionId) {
  const rows = db
    .prepare('SELECT * FROM practice_submissions WHERE session_id = ?')
    .all(sessionId);
  const map = {};
  for (const r of rows) {
    map[r.problem_id] = {
      problemId: r.problem_id,
      courseId: r.course_id,
      code: r.code,
      passedCount: Number(r.passed_count),
      totalCount: Number(r.total_count),
      allPassed: Boolean(r.all_passed),
      submittedAt: r.submitted_at,
    };
  }
  return map;
}

export function saveAptitudeAttempt(
  sessionId,
  { mode, category, score, total, percentage, timeTakenSeconds, sectionBreakdown }
) {
  const id = uid('apt');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO aptitude_attempts
      (id, session_id, mode, category, score, total, percentage, time_taken_seconds, section_breakdown_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    mode,
    category,
    score,
    total,
    percentage,
    Math.max(0, Math.round(Number(timeTakenSeconds) || 0)),
    JSON.stringify(sectionBreakdown || []),
    createdAt
  );
  return {
    id,
    mode,
    category,
    score,
    total,
    percentage,
    timeTakenSeconds: Math.max(0, Math.round(Number(timeTakenSeconds) || 0)),
    sectionBreakdown: sectionBreakdown || [],
    createdAt,
  };
}

export function listAptitudeAttempts(sessionId) {
  return db
    .prepare('SELECT * FROM aptitude_attempts WHERE session_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(sessionId)
    .map((r) => ({
      id: r.id,
      mode: r.mode,
      category: r.category,
      score: Number(r.score),
      total: Number(r.total),
      percentage: Number(r.percentage),
      timeTakenSeconds: Number(r.time_taken_seconds || 0),
      sectionBreakdown: JSON.parse(r.section_breakdown_json || '[]'),
      createdAt: r.created_at,
    }));
}
