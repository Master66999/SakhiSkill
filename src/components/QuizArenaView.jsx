import React, { useState } from 'react';
import {
  Award,
  Sparkles,
  Loader2,
  Check,
  X,
  ArrowRight,
  RotateCcw,
  Trash2,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client.js';

export default function QuizArenaView({
  course,
  courses = [],
  lessonProgress,
  quizAttempts,
  stats,
  achievements = [],
  language,
  onQuizSubmitted,
  onDeleteCourse,
  onOpenCourse,
  onCreateCourse,
}) {
  const [selectedLessons, setSelectedLessons] = useState([]);
  const [numQuestions, setNumQuestions] = useState(4);
  const [generating, setGenerating] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [revealed, setRevealed] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!course) {
    return (
      <div className="tactile-card-lg bg-surface p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-3xl font-extrabold text-ink">Create a quest to unlock quizzes</h1>
        <p className="text-sm font-medium text-muted">
          Quizzes are tailored directly from the lessons in your active quest.
        </p>
        <button
          type="button"
          onClick={onCreateCourse}
          className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold cursor-pointer"
        >
          Start my quest
        </button>
      </div>
    );
  }

  const allLessons = course.modules.flatMap((m) => m.lessons);
  const completedLessons = allLessons.filter((l) => lessonProgress[l.id]?.completed);

  function toggleLesson(id) {
    setSelectedLessons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleGenerateQuiz() {
    setGenerating(true);
    setError('');
    setResult(null);
    setAnswers({});
    setRevealed({});
    setCurrentIdx(0);
    try {
      const targetIds = selectedLessons.length
        ? selectedLessons
        : completedLessons.length
          ? completedLessons.map((l) => l.id)
          : allLessons.slice(0, 3).map((l) => l.id);

      const res = await api.generateQuiz({
        courseId: course.id,
        lessonIds: targetIds,
        language,
        numQuestions,
      });
      setActiveQuiz(res.quiz);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  function handleSelectOption(qIdx, oIdx) {
    if (revealed[qIdx]) return;
    setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
    setRevealed((prev) => ({ ...prev, [qIdx]: true }));
  }

  async function handleFinishQuiz() {
    if (!activeQuiz) return;
    setSubmitting(true);
    setError('');
    try {
      const orderedAnswers = activeQuiz.questions.map((_, idx) => answers[idx] ?? -1);
      const res = await api.submitQuiz({
        courseId: course.id,
        title: activeQuiz.title,
        questions: activeQuiz.questions,
        answers: orderedAnswers,
        language,
      });
      setResult(res);
      onQuizSubmitted(res.state);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const currentQuestion = activeQuiz?.questions?.[currentIdx];
  const totalQ = activeQuiz?.questions?.length || 0;
  const progressPct = totalQ > 0 ? Math.round(((currentIdx + 1) / totalQ) * 100) : 0;

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="text-center space-y-1">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          Quiz & Progress — {course.skill}
        </h1>
        <p className="text-sm sm:text-base font-semibold text-white/90">
          One question at a time, with instant explanations.
        </p>
      </div>

      {/* Quiz Setup */}
      {!activeQuiz && (
        <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-5">
          <div className="space-y-2.5">
            <h2 className="text-xl font-extrabold text-ink">Pick lessons for your quiz</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {allLessons.map((lesson) => {
                const checked = selectedLessons.includes(lesson.id);
                const done = Boolean(lessonProgress[lesson.id]?.completed);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => toggleLesson(lesson.id)}
                    className={`tactile-btn p-3 text-left flex items-center justify-between gap-2 cursor-pointer ${
                      checked ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                    }`}
                  >
                    <span className="text-xs font-extrabold truncate">{lesson.title}</span>
                    {done && (
                      <span className="bg-green text-ink border-2 border-ink rounded-full px-2 py-0.5 text-[10px] font-extrabold shrink-0">
                        Done
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t-2 border-[#E9EBF6]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-muted">Questions:</span>
              {[3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNumQuestions(n)}
                  className={`tactile-btn px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                    numQuestions === n ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={generating}
              className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Building quiz...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Start quiz
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="rounded-2xl bg-pink/20 border-2 border-ink p-3 text-xs font-bold text-ink">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Single-Question Quiz Runner */}
      {activeQuiz && !result && currentQuestion && (
        <div className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-extrabold text-muted">
              Question {currentIdx + 1} of {totalQ}
            </span>
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="text-xs font-extrabold text-violet underline cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-4 bg-[#ECEEF8] border-3 border-ink rounded-full overflow-hidden">
            <div
              className="h-full bg-green transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-ink leading-snug">
            {currentQuestion.question}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, oIdx) => {
              const isRevealed = Boolean(revealed[currentIdx]);
              const isChosen = answers[currentIdx] === oIdx;
              const isRight = oIdx === currentQuestion.correctIndex;

              let bg = 'bg-[#F6F7FC] text-ink';
              if (isRevealed) {
                if (isRight) bg = 'bg-green text-ink';
                else if (isChosen) bg = 'bg-pink/30 text-ink';
              }

              return (
                <button
                  key={oIdx}
                  type="button"
                  disabled={isRevealed}
                  onClick={() => handleSelectOption(currentIdx, oIdx)}
                  className={`tactile-btn ${bg} p-4 text-left text-sm font-bold flex items-start justify-between gap-2 cursor-pointer`}
                >
                  <span>{opt}</span>
                  {isRevealed && isRight && <Check className="w-4 h-4 shrink-0 mt-0.5 stroke-[3]" />}
                  {isRevealed && isChosen && !isRight && (
                    <X className="w-4 h-4 shrink-0 mt-0.5 stroke-[3]" />
                  )}
                </button>
              );
            })}
          </div>

          {revealed[currentIdx] && (
            <div className="rounded-2xl bg-sky/45 border-2 border-ink p-4 space-y-1">
              <div className="text-sm font-extrabold text-ink">
                {answers[currentIdx] === currentQuestion.correctIndex
                  ? 'Spot on!'
                  : 'Not quite — here is why:'}
              </div>
              <p className="text-sm font-medium text-ink">{currentQuestion.explanation}</p>
            </div>
          )}

          <div className="flex justify-end pt-1">
            {currentIdx + 1 < totalQ ? (
              <button
                type="button"
                disabled={!revealed[currentIdx]}
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                Next question
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!revealed[currentIdx] || submitting}
                onClick={handleFinishQuiz}
                className="tactile-btn bg-green text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                See my score
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quiz Result Summary */}
      {activeQuiz && result && (
        <div className="tactile-card-lg bg-surface p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex w-16 h-16 rounded-full bg-green border-3 border-ink items-center justify-center mx-auto shadow-[0_4px_0_#17123A]">
            <Award className="w-8 h-8 text-ink" />
          </div>
          <div>
            <h2 className="text-3xl font-extrabold text-ink">
              {result.attempt.score} / {result.attempt.total} ({result.attempt.percentage}%)
            </h2>
            <p className="text-sm font-semibold text-muted mt-1">{result.attempt.title}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveQuiz(null);
              setResult(null);
            }}
            className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Take another quiz
          </button>
        </div>
      )}

      {/* Progress, Milestones & Quests Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="tactile-card-lg bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-ink">Milestones</h2>
            <Trophy className="w-5 h-5 text-ink" />
          </div>
          <div className="space-y-2.5">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl border-3 border-ink p-3 flex items-center gap-3 shadow-[0_3px_0_#17123A] ${
                  a.unlocked ? 'bg-green/25' : 'bg-[#F6F7FC] opacity-75'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full border-2 border-ink flex items-center justify-center text-xs font-extrabold shrink-0 ${
                    a.unlocked ? 'bg-green text-ink' : 'bg-surface text-ink'
                  }`}
                >
                  {a.unlocked ? <Check className="w-4 h-4 stroke-[3]" /> : '•'}
                </span>
                <div>
                  <div className="text-sm font-extrabold text-ink">{a.title}</div>
                  <div className="text-xs font-medium text-muted">{a.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="tactile-card-lg bg-surface p-6 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            Your quests ({courses.length}) • Overall {stats?.overallProgress || 0}%
          </h2>
          <div className="space-y-2.5">
            {courses.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border-3 border-ink bg-[#F6F7FC] p-3.5 flex items-center justify-between gap-3 shadow-[0_3px_0_#17123A]"
              >
                <button
                  type="button"
                  onClick={() => onOpenCourse(c.id)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="text-sm font-extrabold text-ink truncate">{c.title}</div>
                  <div className="text-xs font-semibold text-muted">
                    {c.skill} • {c.level} • {c.dailyMinutes} min/day
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCourse(c.id)}
                  aria-label={`Delete ${c.title}`}
                  className="p-2 rounded-xl hover:bg-pink/25 text-ink cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {quizAttempts.length > 0 && (
            <div className="pt-3 border-t-2 border-[#E9EBF6] space-y-2">
              <div className="text-sm font-extrabold text-ink">Recent quiz scores</div>
              {quizAttempts.slice(0, 4).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between text-xs font-bold bg-sky/35 border-2 border-ink rounded-xl px-3 py-2"
                >
                  <span className="truncate pr-2">{q.title}</span>
                  <span className="shrink-0">{q.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
