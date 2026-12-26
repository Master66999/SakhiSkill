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
`);

for (const colSql of [
  `ALTER TABLE lesson_progress ADD COLUMN ease_factor REAL NOT NULL DEFAULT 2.5`,
  `ALTER TABLE lesson_progress ADD COLUMN interval_days INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE lesson_progress ADD COLUMN next_review_at TEXT`,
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
