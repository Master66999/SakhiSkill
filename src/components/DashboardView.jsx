import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Briefcase,
  CheckCircle2,
  Clock,
  Code2,
  Crown,
  Flame,
  Layers,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { api } from '../api/client.js';

const RECOMMENDED_SKILLS = [
  { skill: 'Python', subtitle: 'Automate tasks & build scripts', tag: 'Popular', bg: 'bg-yellow' },
  { skill: 'SQL', subtitle: 'Query databases with confidence', tag: 'Data', bg: 'bg-sky' },
  { skill: 'Web dev', subtitle: 'Build modern interactive sites', tag: 'Frontend', bg: 'bg-green' },
  { skill: 'System Design', subtitle: 'Scale APIs, caches & queues', tag: 'Architecture', bg: 'bg-pink' },
];

function getCourseProgress(course, lessonProgress = {}) {
  const lessons = (course?.modules || []).flatMap((m) => m.lessons || []);
  const total = lessons.length;
  const completed = lessons.filter((l) => lessonProgress[l.id]?.completed).length;
  const nextLesson = lessons.find((l) => !lessonProgress[l.id]?.completed) || lessons[0] || null;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, nextLesson, percent };
}

export default function DashboardView({
  user,
  state,
  activeCourse,
  onStartQuest,
  onContinueLesson,
  onSelectCourse,
  onOpenTutor,
  onOpenQuiz,
  onOpenInterview,
  onOpenPractice,
  onOpenAptitude,
  onOpenFlashcards,
  onOpenAccount,
}) {
  const [quickSkill, setQuickSkill] = useState('');
  const [certificates, setCertificates] = useState([]);
  const [certNotice, setCertNotice] = useState('');

  useEffect(() => {
    api
      .getCertificates()
      .then((res) => setCertificates(res.certificates || []))
      .catch(() => {});
  }, []);

  async function handleClaimCertificate(courseId) {
    setCertNotice('');
    try {
      const res = await api.issueCertificate(courseId);
      setCertificates((prev) => {
        const exists = prev.some((c) => c.id === res.certificate.id);
        return exists ? prev : [res.certificate, ...prev];
      });
      setCertNotice(`Certificate issued! Verification ID: ${res.certificate.id}`);
    } catch (err) {
      setCertNotice(err.message);
    }
  }
  const courses = state?.courses || [];
  const stats = state?.stats || {};
  const lessonProgress = state?.lessonProgress || {};
  const quizAttempts = state?.quizAttempts || [];
  const achievements = state?.achievements || [];
  const dueReviews = state?.dueReviews || [];

  const totalXp = (stats.completedLessons || 0) * 50 + (stats.quizzesTaken || 0) * 30;
  const learnerLevel = Math.max(1, Math.floor(totalXp / 150) + 1);
  const xpIntoLevel = totalXp % 150;

  const dailyGoalPct = Math.min(
    100,
    Math.round(((stats.todayMinutes || 0) / Math.max(1, stats.dailyGoalMinutes || 20)) * 100)
  );

  const heroCourse = activeCourse || courses[0] || null;
  const heroProgress = heroCourse ? getCourseProgress(heroCourse, lessonProgress) : null;

  const latestQuiz = quizAttempts[0] || null;
  const firstDueReview = dueReviews[0] || null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Greeting & Quick Actions */}
      <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-white">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 bg-white/15 border-2 border-white/30 rounded-full px-3 py-1 text-xs font-extrabold">
            <Zap className="w-3.5 h-3.5 text-yellow" />
            <span>Level {learnerLevel} Learner</span>
            <span className="text-white/70">•</span>
            <span className="text-yellow">{totalXp} XP</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'Learner'}!
          </h1>
          <p className="text-white/85 text-sm sm:text-base">
            {heroCourse
              ? 'Pick up right where you left off or explore a new skill.'
              : 'Launch your first AI-personalised learning quest today.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onStartQuest('')}
            className="tactile-btn bg-yellow text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Quest
          </button>
          <button
            type="button"
            onClick={onOpenTutor}
            className="tactile-btn bg-pink text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            AI Tutor
          </button>
          <button
            type="button"
            onClick={onOpenQuiz}
            className="tactile-btn bg-surface text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            Quiz Arena
          </button>
          <button
            type="button"
            onClick={onOpenInterview}
            className="tactile-btn bg-green text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Briefcase className="w-4 h-4" />
            AI Interview
          </button>
          <button
            type="button"
            onClick={onOpenPractice}
            className="tactile-btn bg-sky text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-4 h-4" />
            Coding Practice
          </button>
          <button
            type="button"
            onClick={onOpenAptitude}
            className="tactile-btn bg-yellow text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Brain className="w-4 h-4" />
            Aptitude Test
          </button>
          <button
            type="button"
            onClick={onOpenFlashcards}
            className="tactile-btn bg-surface text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            Flashcards
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="tactile-btn bg-sky text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-4 h-4" />
            {user?.plan === 'pro' ? 'Pro Plan' : 'Plan & Privacy'}
          </button>
        </div>
      </section>

      {/* Zone 1: Hero "What Do I Do Next?" Widget */}
      {heroCourse && heroProgress ? (
        <section className="tactile-card-lg p-6 sm:p-7 text-ink">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-sky border-2 border-ink text-xs font-extrabold uppercase tracking-wide">
                  Continue Learning
                </span>
                <span className="px-3 py-1 rounded-full bg-surface border-2 border-ink text-xs font-bold text-muted">
                  {heroCourse.level} • {heroCourse.language}
                </span>
                {courses.length > 1 && (
                  <select
                    aria-label="Switch active quest"
                    value={heroCourse.id}
                    onChange={(e) => onSelectCourse(e.target.value)}
                    className="tactile-input px-3 py-1 text-xs font-extrabold bg-white cursor-pointer"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-ink truncate">
                  {heroCourse.title}
                </h2>
                {heroProgress.nextLesson && (
                  <p className="text-sm sm:text-base text-muted font-bold mt-1">
                    Up next: <span className="text-ink">{heroProgress.nextLesson.title}</span>
                  </p>
                )}
              </div>

              <div className="max-w-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-muted">
                  <span>
                    {heroProgress.completed} of {heroProgress.total} lessons completed
                  </span>
                  <span className="text-ink">{heroProgress.percent}%</span>
                </div>
                <div className="w-full h-3.5 bg-sky/40 rounded-full border-2 border-ink overflow-hidden">
                  <div
                    className="h-full bg-green transition-all duration-300"
                    style={{ width: `${heroProgress.percent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onContinueLesson(heroCourse.id, heroProgress.nextLesson?.id)}
                className="tactile-btn bg-yellow text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-ink" />
                Resume Lesson
              </button>
              <button
                type="button"
                onClick={onOpenQuiz}
                className="tactile-btn bg-sky text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Practice Quiz
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="tactile-card-lg p-6 sm:p-8 text-ink">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              Start Your First Quest
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              What skill do you want to master next?
            </h2>
            <p className="text-sm sm:text-base text-muted">
              Type any topic—Python, SQL, Personal Finance, or System Design—and SkillSaathi will build a tailored roadmap in your language.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onStartQuest(quickSkill.trim());
              }}
              className="flex flex-col sm:flex-row gap-3 pt-1"
            >
              <input
                type="text"
                value={quickSkill}
                onChange={(e) => setQuickSkill(e.target.value)}
                placeholder="e.g. Python for automation, SQL joins, System Design..."
                className="tactile-input flex-1 px-4 py-3 text-sm font-bold"
              />
              <button
                type="submit"
                className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Build My Quest
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Zone 2: Gamification & Motivation Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tactile-card p-5 text-ink space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Learning Streak
            </span>
            <div className="w-9 h-9 rounded-xl bg-yellow border-2 border-ink flex items-center justify-center">
              <Flame className="w-5 h-5 text-ink" />
            </div>
          </div>
          <div className="text-3xl font-extrabold">{stats.streak || 0} days</div>
          <p className="text-xs text-muted font-bold">
            {(stats.streak || 0) > 0
              ? 'Keep the momentum going today!'
              : 'Complete 1 lesson to ignite your streak.'}
          </p>
        </div>

        <div className="tactile-card p-5 text-ink space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Today&apos;s Goal
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky border-2 border-ink flex items-center justify-center">
              <Clock className="w-5 h-5 text-ink" />
            </div>
          </div>
          <div className="text-3xl font-extrabold">
            {stats.todayMinutes || 0}
            <span className="text-base font-bold text-muted">
              {' '}
              / {stats.dailyGoalMinutes || 20}m
            </span>
          </div>
          <div className="w-full h-2.5 bg-sky/40 rounded-full border-2 border-ink overflow-hidden">
            <div className="h-full bg-green" style={{ width: `${dailyGoalPct}%` }} />
          </div>
        </div>

        <div className="tactile-card p-5 text-ink space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Quiz Accuracy
            </span>
            <div className="w-9 h-9 rounded-xl bg-green border-2 border-ink flex items-center justify-center">
              <Target className="w-5 h-5 text-ink" />
            </div>
          </div>
          <div className="text-3xl font-extrabold">{stats.avgQuizScore || 0}%</div>
          <p className="text-xs text-muted font-bold">
            {stats.quizzesTaken || 0} {stats.quizzesTaken === 1 ? 'quiz' : 'quizzes'} completed
          </p>
        </div>

        <div className="tactile-card p-5 text-ink space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Due Reviews
            </span>
            <div className="w-9 h-9 rounded-xl bg-pink border-2 border-ink flex items-center justify-center">
              <RefreshCw className="w-5 h-5 text-ink" />
            </div>
          </div>
          <div className="text-3xl font-extrabold">{stats.dueReviewCount || 0}</div>
          {firstDueReview ? (
            <button
              type="button"
              onClick={() => onContinueLesson(firstDueReview.courseId, firstDueReview.lessonId)}
              className="text-xs font-extrabold text-violet hover:underline cursor-pointer"
            >
              Review due lesson →
            </button>
          ) : (
            <p className="text-xs text-muted font-bold">All caught up on spaced repetition!</p>
          )}
        </div>
      </section>

      {/* Zone 3: Active Quests & Milestones / Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Courses */}
        <div className="lg:col-span-7 tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-violet" />
              <h2 className="text-xl font-extrabold">My Active Quests</h2>
            </div>
            <button
              type="button"
              onClick={() => onStartQuest('')}
              className="text-xs font-extrabold text-violet hover:underline cursor-pointer"
            >
              + Add Quest
            </button>
          </div>

          {courses.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-ink/25 bg-sky/20 p-6 text-center space-y-2">
              <p className="font-extrabold text-sm">No quests created yet</p>
              <p className="text-xs text-muted">
                Pick a recommended skill below or click &ldquo;New Quest&rdquo; to generate your first roadmap.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {courses.map((course) => {
                const prog = getCourseProgress(course, lessonProgress);
                return (
                  <div
                    key={course.id}
                    className="rounded-2xl border-3 border-ink bg-sky/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base text-ink truncate">
                          {course.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border-2 border-ink text-[11px] font-extrabold">
                          {course.level}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2.5 bg-white rounded-full border-2 border-ink overflow-hidden max-w-xs">
                          <div className="h-full bg-green" style={{ width: `${prog.percent}%` }} />
                        </div>
                        <span className="text-xs font-extrabold text-muted">
                          {prog.completed}/{prog.total} ({prog.percent}%)
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {prog.percent === 100 && (
                        <button
                          type="button"
                          onClick={() => handleClaimCertificate(course.id)}
                          className="tactile-btn bg-green text-ink px-3 py-2 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Certificate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onContinueLesson(course.id, prog.nextLesson?.id)}
                        className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
                      >
                        Open Quest
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Milestones & Performance Insight */}
        <div className="lg:col-span-5 tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-pink" />
              <h2 className="text-xl font-extrabold">Milestones &amp; XP</h2>
            </div>
            <span className="text-xs font-extrabold text-muted">{xpIntoLevel}/150 XP to Lv.{learnerLevel + 1}</span>
          </div>

          <div className="w-full h-3 bg-sky/40 rounded-full border-2 border-ink overflow-hidden">
            <div
              className="h-full bg-yellow"
              style={{ width: `${Math.round((xpIntoLevel / 150) * 100)}%` }}
            />
          </div>

          <div className="space-y-2.5 pt-1">
            {achievements.map((ach) => (
              <div
                key={ach.id}
                className={`rounded-2xl border-2 border-ink px-3.5 py-2.5 flex items-center gap-3 ${
                  ach.unlocked ? 'bg-green/20' : 'bg-white opacity-65'
                }`}
              >
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 ${ach.unlocked ? 'text-green' : 'text-muted'}`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink leading-tight">{ach.title}</p>
                  <p className="text-xs text-muted truncate">{ach.description}</p>
                </div>
              </div>
            ))}
          </div>

          {latestQuiz && (
            <div className="rounded-2xl border-2 border-ink bg-sky/35 p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-ink">Latest Quiz Insight</p>
              <p className="text-muted font-bold">
                Scored <span className="text-ink">{latestQuiz.percentage}%</span> on{' '}
                {latestQuiz.title}.{' '}
                {latestQuiz.percentage >= 80
                  ? 'Strong mastery — ready for the next module!'
                  : 'Review the lesson notes or ask the AI Tutor to strengthen weak spots.'}
              </p>
            </div>
          )}
          {certNotice && (
            <div className="rounded-xl border-2 border-ink bg-yellow/40 px-3.5 py-2 text-xs font-extrabold">
              {certNotice}
            </div>
          )}

          {certificates.length > 0 && (
            <div className="space-y-2 pt-2 border-t-2 border-ink/10">
              <p className="text-xs font-extrabold uppercase text-muted">Verified Certificates</p>
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="rounded-xl border-2 border-ink bg-green/20 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold truncate">{cert.courseTitle}</p>
                    <p className="text-muted font-bold">ID: {cert.id}</p>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-green shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Zone 4: Recommended Skills Discovery */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-white">
          <h2 className="text-xl font-extrabold">Recommended Skills to Explore</h2>
          <span className="text-xs font-bold text-white/80">1-click AI roadmap</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {RECOMMENDED_SKILLS.map((item) => (
            <button
              key={item.skill}
              type="button"
              onClick={() => onStartQuest(item.skill)}
              className={`tactile-btn ${item.bg} text-ink p-4 text-left flex flex-col justify-between gap-3 cursor-pointer`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="px-2.5 py-0.5 rounded-full bg-white/85 border-2 border-ink text-[11px] font-extrabold">
                  {item.tag}
                </span>
                <ArrowRight className="w-4 h-4" />
              </div>
              <div>
                <p className="text-lg font-extrabold">{item.skill}</p>
                <p className="text-xs font-bold text-ink/80 mt-0.5">{item.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
