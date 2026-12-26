import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

let client = null;

export function isSupabaseConfigured() {
  return Boolean(config.supabaseUrl && config.supabaseServiceKey && config.supabaseServiceKey.length > 20);
}

function getClient() {
  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (url, options = {}) =>
          fetch(url, { ...options, signal: options.signal || AbortSignal.timeout(4000) }),
      },
    });
  }
  return client;
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

function normalizeModules(courseId, rawModules) {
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

function mapCourseRow(row) {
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
    modules: typeof row.modules_json === 'string' ? JSON.parse(row.modules_json) : row.modules_json,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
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

export async function createCourse(
  sessionId,
  { skill, title, subtitle, level, goal, dailyMinutes, language, estimatedWeeks, modules, isDemo }
) {
  const sb = getClient();
  const id = uid('course');
  const normalizedModules = normalizeModules(id, modules);
  const createdAt = new Date().toISOString();

  const { data, error } = await sb
    .from('ss_courses')
    .insert({
      id,
      session_id: sessionId,
      skill,
      title,
      subtitle,
      level,
      goal,
      daily_minutes: dailyMinutes,
      language,
      estimated_weeks: estimatedWeeks || 3,
      modules_json: normalizedModules,
      is_demo: Boolean(isDemo),
      created_at: createdAt,
    })
    .select()
    .single();

  if (error) throw new Error(`Supabase createCourse failed: ${error.message}`);
  return mapCourseRow(data);
}

export async function getCourseById(sessionId, courseId) {
  const sb = getClient();
  const { data, error } = await sb
    .from('ss_courses')
    .select('*')
    .eq('id', courseId)
    .eq('session_id', sessionId)
    .maybeSingle();

  if (error) throw new Error(`Supabase getCourseById failed: ${error.message}`);
  return mapCourseRow(data);
}

export async function deleteCourse(sessionId, courseId) {
  const sb = getClient();
  const existing = await getCourseById(sessionId, courseId);
  if (!existing) return false;

  await sb.from('ss_lesson_contents').delete().eq('course_id', courseId).eq('session_id', sessionId);
  await sb.from('ss_lesson_progress').delete().eq('course_id', courseId).eq('session_id', sessionId);
  await sb.from('ss_quiz_attempts').delete().eq('course_id', courseId).eq('session_id', sessionId);
  await sb.from('ss_tutor_messages').delete().eq('course_id', courseId).eq('session_id', sessionId);
  await sb.from('ss_lesson_feedback').delete().eq('course_id', courseId).eq('session_id', sessionId);
  const { error } = await sb.from('ss_courses').delete().eq('id', courseId).eq('session_id', sessionId);
  if (error) throw new Error(`Supabase deleteCourse failed: ${error.message}`);
  return true;
}

export async function getLessonContent(sessionId, lessonId) {
  const sb = getClient();
  const { data, error } = await sb
    .from('ss_lesson_contents')
    .select('content_json')
    .eq('lesson_id', lessonId)
    .eq('session_id', sessionId)
    .maybeSingle();

  if (error) throw new Error(`Supabase getLessonContent failed: ${error.message}`);
  if (!data) return null;
  return typeof data.content_json === 'string' ? JSON.parse(data.content_json) : data.content_json;
}

export async function saveLessonContent(sessionId, courseId, lessonId, content) {
  const sb = getClient();
  const { error } = await sb.from('ss_lesson_contents').upsert(
    {
      lesson_id: lessonId,
      session_id: sessionId,
      course_id: courseId,
      content_json: content,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'lesson_id' }
  );
  if (error) throw new Error(`Supabase saveLessonContent failed: ${error.message}`);
}

export async function recordDailyActivity(sessionId, { minutes = 0, lessonsCompleted = 0, quizzesTaken = 0 }) {
  const sb = getClient();
  const today = todayIsoDate();
  const { data: existing } = await sb
    .from('ss_daily_logs')
    .select('*')
    .eq('session_id', sessionId)
    .eq('date', today)
    .maybeSingle();

  const next = {
    session_id: sessionId,
    date: today,
    minutes_studied: (existing?.minutes_studied || 0) + minutes,
    lessons_completed: (existing?.lessons_completed || 0) + lessonsCompleted,
    quizzes_taken: (existing?.quizzes_taken || 0) + quizzesTaken,
  };

  const { error } = await sb.from('ss_daily_logs').upsert(next, { onConflict: 'session_id,date' });
  if (error) throw new Error(`Supabase recordDailyActivity failed: ${error.message}`);
}

export async function markLessonComplete(sessionId, courseId, lessonId, durationMinutes = 15, knowledgeScore = null) {
  const sb = getClient();
  const { data: existing } = await sb
    .from('ss_lesson_progress')
    .select('*')
    .eq('lesson_id', lessonId)
    .eq('session_id', sessionId)
    .maybeSingle();

  const alreadyDone = Boolean(existing?.completed);
  const now = new Date();
  const nextReview = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const { error } = await sb.from('ss_lesson_progress').upsert(
    {
      lesson_id: lessonId,
      session_id: sessionId,
      course_id: courseId,
      completed: true,
      completed_at: existing?.completed_at || now.toISOString(),
      knowledge_score: knowledgeScore ?? existing?.knowledge_score ?? null,
      ease_factor: existing?.ease_factor ?? 2.5,
      interval_days: existing?.interval_days ?? 1,
      next_review_at: existing?.next_review_at || nextReview,
    },
    { onConflict: 'lesson_id' }
  );
  if (error) throw new Error(`Supabase markLessonComplete failed: ${error.message}`);

  if (!alreadyDone) {
    await recordDailyActivity(sessionId, { minutes: durationMinutes, lessonsCompleted: 1 });
  }
}

export async function updateSpacedRepetition(sessionId, courseId, lessonId, quality) {
  const sb = getClient();
  const { data: existing } = await sb
    .from('ss_lesson_progress')
    .select('*')
    .eq('lesson_id', lessonId)
    .eq('session_id', sessionId)
    .maybeSingle();

  // SM-2 simplified algorithm (quality: 1=hard, 3=good, 5=easy)
  const q = Math.min(5, Math.max(1, Number(quality) || 3));
  let ease = existing?.ease_factor ?? 2.5;
  let interval = existing?.interval_days ?? 1;

  if (q < 3) {
    interval = 1;
  } else if (interval <= 1) {
    interval = 3;
  } else {
    interval = Math.round(interval * ease);
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const nextReviewAt = new Date(Date.now() + interval * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await sb.from('ss_lesson_progress').upsert(
    {
      lesson_id: lessonId,
      session_id: sessionId,
      course_id: courseId,
      completed: existing?.completed ?? true,
      completed_at: existing?.completed_at || new Date().toISOString(),
      ease_factor: Number(ease.toFixed(2)),
      interval_days: interval,
      next_review_at: nextReviewAt,
    },
    { onConflict: 'lesson_id' }
  );
  if (error) throw new Error(`Supabase updateSpacedRepetition failed: ${error.message}`);
  return { easeFactor: Number(ease.toFixed(2)), intervalDays: interval, nextReviewAt };
}

export async function saveExerciseFeedback(sessionId, courseId, lessonId, submission, feedback) {
  const sb = getClient();
  const { data: existing } = await sb
    .from('ss_lesson_progress')
    .select('completed, completed_at, knowledge_score')
    .eq('lesson_id', lessonId)
    .eq('session_id', sessionId)
    .maybeSingle();

  const { error } = await sb.from('ss_lesson_progress').upsert(
    {
      lesson_id: lessonId,
      session_id: sessionId,
      course_id: courseId,
      completed: existing?.completed ?? false,
      completed_at: existing?.completed_at ?? null,
      knowledge_score: existing?.knowledge_score ?? null,
      exercise_submission: submission,
      exercise_feedback: feedback,
    },
    { onConflict: 'lesson_id' }
  );
  if (error) throw new Error(`Supabase saveExerciseFeedback failed: ${error.message}`);
}

export async function saveLessonFeedback(sessionId, { courseId, lessonId, rating, note = '' }) {
  const sb = getClient();
  const id = uid('fb');
  const { error } = await sb.from('ss_lesson_feedback').insert({
    id,
    session_id: sessionId,
    course_id: courseId,
    lesson_id: lessonId,
    rating,
    note: String(note || '').slice(0, 500),
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Supabase saveLessonFeedback failed: ${error.message}`);
  return { id, courseId, lessonId, rating };
}

export async function saveQuizAttempt(
  sessionId,
  { courseId, title, questions, answers, score, total, percentage, language }
) {
  const sb = getClient();
  const id = uid('quiz');
  const createdAt = new Date().toISOString();

  const { error } = await sb.from('ss_quiz_attempts').insert({
    id,
    session_id: sessionId,
    course_id: courseId,
    title,
    questions_json: questions,
    answers_json: answers,
    score,
    total,
    percentage,
    language,
    created_at: createdAt,
  });
  if (error) throw new Error(`Supabase saveQuizAttempt failed: ${error.message}`);

  await recordDailyActivity(sessionId, { minutes: 5, quizzesTaken: 1 });
  return { id, courseId, title, questions, answers, score, total, percentage, language, createdAt };
}

export async function addTutorMessage(
  sessionId,
  { courseId, lessonId = null, role, content, language, isDemo = false }
) {
  const sb = getClient();
  const id = uid('msg');
  const createdAt = new Date().toISOString();

  const { error } = await sb.from('ss_tutor_messages').insert({
    id,
    session_id: sessionId,
    course_id: courseId,
    lesson_id: lessonId,
    role,
    content,
    language,
    is_demo: Boolean(isDemo),
    created_at: createdAt,
  });
  if (error) throw new Error(`Supabase addTutorMessage failed: ${error.message}`);
  return { id, courseId, lessonId, role, content, language, isDemo: Boolean(isDemo), createdAt };
}

export async function getTutorMessages(sessionId, courseId, limit = 30) {
  const sb = getClient();
  const { data, error } = await sb
    .from('ss_tutor_messages')
    .select('*')
    .eq('session_id', sessionId)
    .eq('course_id', courseId)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) throw new Error(`Supabase getTutorMessages failed: ${error.message}`);
  return (data || []).map((row) => ({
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

export async function getAppState(sessionId) {
  const sb = getClient();

  const [coursesRes, progressRes, contentsRes, quizzesRes, tutorRes, logsRes] = await Promise.all([
    sb.from('ss_courses').select('*').eq('session_id', sessionId).order('created_at', { ascending: false }),
    sb.from('ss_lesson_progress').select('*').eq('session_id', sessionId),
    sb.from('ss_lesson_contents').select('lesson_id, content_json').eq('session_id', sessionId),
    sb
      .from('ss_quiz_attempts')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false })
      .limit(30),
    sb.from('ss_tutor_messages').select('*').eq('session_id', sessionId).order('created_at', { ascending: true }),
    sb.from('ss_daily_logs').select('*').eq('session_id', sessionId).order('date', { ascending: false }).limit(30),
  ]);

  if (coursesRes.error) throw new Error(coursesRes.error.message);
  if (progressRes.error) throw new Error(progressRes.error.message);
  if (contentsRes.error) throw new Error(contentsRes.error.message);
  if (quizzesRes.error) throw new Error(quizzesRes.error.message);
  if (tutorRes.error) throw new Error(tutorRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);

  const courses = (coursesRes.data || []).map(mapCourseRow);

  const lessonProgress = {};
  for (const row of progressRes.data || []) {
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

  const lessonContents = {};
  for (const row of contentsRes.data || []) {
    lessonContents[row.lesson_id] =
      typeof row.content_json === 'string' ? JSON.parse(row.content_json) : row.content_json;
  }

  const quizAttempts = (quizzesRes.data || []).map((row) => ({
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    questions: typeof row.questions_json === 'string' ? JSON.parse(row.questions_json) : row.questions_json,
    answers: typeof row.answers_json === 'string' ? JSON.parse(row.answers_json) : row.answers_json,
    score: row.score,
    total: row.total,
    percentage: row.percentage,
    language: row.language,
    createdAt: row.created_at,
  }));

  const tutorByCourse = {};
  for (const row of tutorRes.data || []) {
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

  const dailyLogs = logsRes.data || [];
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

  const nowIso = new Date().toISOString();
  const dueReviews = Object.values(lessonProgress).filter(
    (p) => p.completed && (!p.nextReviewAt || p.nextReviewAt <= nowIso)
  );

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
