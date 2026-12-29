import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client.js';

const CATEGORIES = [
  'All',
  'Quantitative',
  'Logical',
  'Verbal',
  'GK',
  'Data Interpretation',
  'Pseudo Code',
];

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function AptitudeView() {
  const [history, setHistory] = useState([]);
  const [sets, setSets] = useState([]);
  const [selectedSetId, setSelectedSetId] = useState('set-1');
  const [totalBankCount, setTotalBankCount] = useState(95);
  const [category, setCategory] = useState('All');
  const [questionCount, setQuestionCount] = useState(15);
  const [mode, setMode] = useState('mock'); // mock | practice

  // Active exam state
  const [phase, setPhase] = useState('setup'); // setup | exam | results
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [marked, setMarked] = useState(new Set());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const timerRef = useRef(null);
  const answersRef = useRef(answers);
  const questionsRef = useRef(questions);
  const secondsLeftRef = useRef(secondsLeft);

  answersRef.current = answers;
  questionsRef.current = questions;
  secondsLeftRef.current = secondsLeft;

  useEffect(() => {
    Promise.all([
      api.getAptitudeHistory().then((res) => {
        setHistory(res.attempts || []);
        if (res.totalBankCount) setTotalBankCount(res.totalBankCount);
      }),
      api.getAptitudeSets().then((res) => {
        setSets(res.sets || []);
        if (res.sets?.[0]?.id) setSelectedSetId(res.sets[0].id);
      }),
    ]).catch(() => {});
    return () => clearInterval(timerRef.current);
  }, []);

  async function handleStartTest(
    selectedMode = mode,
    selectedCat = category,
    selectedCount = questionCount,
    setId = ''
  ) {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAptitudeQuestions({
        category: selectedCat,
        count: selectedCount,
        setId: selectedMode === 'mock' ? setId || selectedSetId : '',
      });
      const qs = res.questions || [];
      if (qs.length === 0) {
        setError('No questions found for this selection.');
        setLoading(false);
        return;
      }
      const duration = qs.length * 60; // 1 min per question (placement standard)
      setMode(selectedMode);
      setCategory(selectedCat);
      setQuestions(qs);
      setAnswers(new Array(qs.length).fill(null));
      setMarked(new Set());
      setCurrentIdx(0);
      setTotalDuration(duration);
      setSecondsLeft(duration);
      setResult(null);
      setPhase('exam');

      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            handleSubmitTest(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitTest(autoSubmitted = false) {
    if (submitting) return;
    clearInterval(timerRef.current);
    setSubmitting(true);
    setError('');
    try {
      const qs = questionsRef.current;
      const ans = answersRef.current;
      const timeTakenSeconds = Math.max(1, totalDuration - secondsLeftRef.current);
      const res = await api.submitAptitudeTest({
        mode,
        category,
        questionIds: qs.map((q) => q.id),
        answers: ans,
        timeTakenSeconds,
      });
      setResult({ ...res, autoSubmitted });
      if (res.history) setHistory(res.history);
      setPhase('results');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function selectOption(optIdx) {
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = optIdx;
      return next;
    });
  }

  function toggleMarkForReview() {
    setMarked((prev) => {
      const next = new Set(prev);
      if (next.has(currentIdx)) next.delete(currentIdx);
      else next.add(currentIdx);
      return next;
    });
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
    }
  }

  // ---- Phase 2: Timed Placement Exam Room ----
  if (phase === 'exam' && questions.length > 0) {
    const q = questions[currentIdx];
    const answeredCount = answers.filter((a) => a !== null && a !== undefined).length;
    const isLowTime = secondsLeft <= 120;

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Exam Status Bar */}
        <div className="tactile-card bg-surface text-ink p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-sky border-2 border-ink text-xs font-extrabold">
              {mode === 'mock' ? 'Placement Mock Test' : `${category} Practice`}
            </span>
            <span className="text-xs font-extrabold text-muted">
              {answeredCount} / {questions.length} Answered
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`px-3.5 py-1.5 rounded-xl border-2 border-ink font-mono text-sm font-extrabold inline-flex items-center gap-1.5 ${
                isLowTime ? 'bg-pink text-ink animate-pulse' : 'bg-yellow text-ink'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmitTest(false)}
              className="tactile-btn bg-green text-ink px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Test'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Question Workspace */}
          <div className="lg:col-span-8 tactile-card-lg bg-surface text-ink p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold">
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky/40 border-2 border-ink text-[11px] font-extrabold">
                  {q.category} • {q.topic}
                </span>
              </div>
              <span className="text-xs font-extrabold text-muted">{q.difficulty}</span>
            </div>

            <h2 className="text-lg sm:text-xl font-extrabold leading-relaxed">{q.question}</h2>

            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const selected = answers[currentIdx] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectOption(idx)}
                    className={`w-full text-left rounded-2xl border-3 border-ink p-3.5 sm:p-4 flex items-center gap-3 font-bold text-sm cursor-pointer transition-colors ${
                      selected ? 'bg-sky shadow-[0_3px_0_#17123A]' : 'bg-white hover:bg-sky/20'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full border-2 border-ink flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        selected ? 'bg-yellow' : 'bg-white'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t-2 border-ink/10">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => selectOption(null)}
                  className="tactile-btn bg-white text-ink px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={toggleMarkForReview}
                  className="tactile-btn bg-yellow text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {marked.has(currentIdx) ? 'Unmark & Next' : 'Mark & Next'}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="tactile-btn bg-white text-ink px-3.5 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentIdx + 1 < questions.length) setCurrentIdx((i) => i + 1);
                  }}
                  disabled={currentIdx + 1 >= questions.length}
                  className="tactile-btn bg-green text-ink px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                >
                  Save &amp; Next
                </button>
              </div>
            </div>
          </div>

          {/* Question Palette */}
          <div className="lg:col-span-4 tactile-card bg-surface text-ink p-5 space-y-4">
            <h3 className="text-sm font-extrabold uppercase text-muted">Question Palette</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((item, idx) => {
                const isAns = answers[idx] !== null && answers[idx] !== undefined;
                const isMarked = marked.has(idx);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-violet bg-sky'
                        : isMarked
                        ? 'bg-yellow'
                        : isAns
                        ? 'bg-green'
                        : 'bg-white'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] font-bold text-muted pt-2 border-t-2 border-ink/10">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-green border border-ink inline-block" /> Answered
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-yellow border border-ink inline-block" /> Marked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-white border border-ink inline-block" /> Unanswered
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---- Phase 3: Results & Step-by-Step Explanations ----
  if (phase === 'results' && result) {
    const verdict =
      result.percentage >= 75
        ? 'Placement Ready'
        : result.percentage >= 55
        ? 'Strong Contender'
        : 'Needs More Practice';

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="tactile-card-lg bg-surface text-ink p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-ink/15">
            <div>
              <span className="px-3 py-1 rounded-full bg-green border-2 border-ink text-xs font-extrabold">
                {verdict}
              </span>
              <h1 className="text-3xl font-extrabold mt-2">
                Score: {result.score} / {result.total} ({result.percentage}%)
              </h1>
              <p className="text-xs font-bold text-muted mt-1">
                Completed in {formatTimer(result.attempt?.timeTakenSeconds || 0)}
                {result.autoSubmitted ? ' (Auto-submitted on timer)' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" /> Take Another Test
            </button>
          </div>

          {/* Section Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(result.sectionBreakdown || []).map((sec) => (
              <div
                key={sec.category}
                className="rounded-2xl border-2 border-ink bg-sky/25 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>{sec.category}</span>
                  <span>
                    {sec.correct}/{sec.total} ({sec.percentage}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-white rounded-full border-2 border-ink overflow-hidden">
                  <div className="h-full bg-green" style={{ width: `${sec.percentage}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Detailed Solutions */}
          <div className="space-y-3">
            <h2 className="text-xl font-extrabold">Answer Key &amp; Explanations</h2>
            {(result.details || []).map((d, idx) => (
              <div
                key={d.id}
                className={`rounded-2xl border-2 border-ink p-4 space-y-2 text-xs sm:text-sm ${
                  d.correct ? 'bg-green/15' : 'bg-pink/15'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-extrabold">
                    Q{idx + 1}. {d.question}
                  </p>
                  {d.correct ? (
                    <CheckCircle2 className="w-5 h-5 text-green shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-pink shrink-0" />
                  )}
                </div>
                <p className="text-xs font-bold">
                  Your Answer:{' '}
                  <span className="text-ink">
                    {d.selectedIndex >= 0 ? d.options[d.selectedIndex] : 'Skipped'}
                  </span>{' '}
                  • Correct:{' '}
                  <span className="text-green font-extrabold">{d.options[d.correctIndex]}</span>
                </p>
                <p className="text-xs bg-white rounded-xl border-2 border-ink p-2.5 font-semibold text-ink/90">
                  {d.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---- Phase 1: Setup & History Screen ----
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="text-white space-y-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
          <Brain className="w-3.5 h-3.5" /> TCS NQT • Infosys • Wipro Placement Prep
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold">
          Aptitude &amp; Reasoning Test Arena
        </h1>
        <p className="text-white/85 text-sm sm:text-base">
          Timed placement mock tests across {totalBankCount}+ curated Quantitative, Logical, Verbal, DI &amp; Pseudo Code questions.
        </p>
      </div>

      {error && (
        <div className="tactile-card bg-pink/20 p-3.5 text-sm font-extrabold text-ink">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 tactile-card-lg p-6 text-ink space-y-5">
          <h2 className="text-xl font-extrabold">Start a Placement Test</h2>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('mock');
                setCategory('All');
                setQuestionCount(15);
              }}
              className={`rounded-2xl border-3 border-ink p-4 text-left cursor-pointer ${
                mode === 'mock' ? 'bg-yellow shadow-[0_3px_0_#17123A]' : 'bg-white'
              }`}
            >
              <p className="font-extrabold text-sm">25 Industry Test Sets</p>
              <p className="text-xs text-muted font-bold mt-0.5">15 Qs • Maths, GK, English, Logic</p>
            </button>

            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`rounded-2xl border-3 border-ink p-4 text-left cursor-pointer ${
                mode === 'practice' ? 'bg-sky shadow-[0_3px_0_#17123A]' : 'bg-white'
              }`}
            >
              <p className="font-extrabold text-sm">Section-Wise Drill</p>
              <p className="text-xs text-muted font-bold mt-0.5">Maths, GK, English, Logic</p>
            </button>
          </div>

          {mode === 'mock' && sets.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase text-muted">
                Select Placement Test Set ({sets.length} Sets Available • 15 Questions Each)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
                {sets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSetId(s.id)}
                    className={`rounded-xl border-2 border-ink px-3 py-2 text-left text-xs font-extrabold cursor-pointer ${
                      selectedSetId === s.id ? 'bg-yellow' : 'bg-sky/20 hover:bg-sky/40'
                    }`}
                  >
                    <p className="truncate">{s.title}</p>
                    <p className="text-[10px] text-muted font-bold">
                      {s.questionCount} Qs • {s.durationMinutes} min
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'practice' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase text-muted">
                Choose Section
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 rounded-full border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      category === cat ? 'bg-green' : 'bg-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold uppercase text-muted">
              Number of Questions (1 min / question)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[5, 10, 15].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`py-2 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                    questionCount === cnt ? 'bg-sky' : 'bg-white'
                  }`}
                >
                  {cnt} Qs ({cnt} min)
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => handleStartTest(mode, category, questionCount)}
            className="tactile-btn w-full bg-yellow text-ink py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Loading Test...
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-ink" /> Begin Timed Placement Test
              </>
            )}
          </button>
        </div>

        {/* Past Attempts */}
        <div className="lg:col-span-5 tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-violet" />
            <h2 className="text-xl font-extrabold">Recent Test Scores</h2>
          </div>

          {history.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-ink/25 bg-sky/20 p-6 text-center text-xs font-bold text-muted">
              No placement tests taken yet. Start a timed mock test to benchmark your readiness!
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {history.map((att) => (
                <div
                  key={att.id}
                  className="rounded-2xl border-2 border-ink bg-sky/25 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm truncate">
                      {att.mode === 'mock' ? 'Full Placement Mock' : `${att.category} Drill`}
                    </p>
                    <p className="text-xs text-muted font-bold">
                      {att.score}/{att.total} • {formatTimer(att.timeTakenSeconds)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full border-2 border-ink text-xs font-extrabold shrink-0 ${
                      att.percentage >= 70 ? 'bg-green' : 'bg-yellow'
                    }`}
                  >
                    {att.percentage}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
