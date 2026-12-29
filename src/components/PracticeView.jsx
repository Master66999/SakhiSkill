import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Send,
  Terminal,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client.js';

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Advanced'];
const TRACKS = ['All', 'Algorithms', 'JavaScript', 'Python', 'SQL', 'System Design'];

function inferTrackFromCourse(course) {
  const s = String(course?.skill || '').toLowerCase();
  if (s.includes('python')) return 'Python';
  if (s.includes('sql') || s.includes('data')) return 'SQL';
  if (s.includes('web') || s.includes('react') || s.includes('js') || s.includes('javascript')) {
    return 'JavaScript';
  }
  if (s.includes('system')) return 'System Design';
  return 'All';
}

export default function PracticeView({ activeCourse }) {
  const [problems, setProblems] = useState([]);
  const [submissions, setSubmissions] = useState({});
  const [totalBankCount, setTotalBankCount] = useState(30);
  const [solvedCount, setSolvedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [levelFilter, setLevelFilter] = useState(activeCourse?.level || 'All');
  const [trackFilter, setTrackFilter] = useState(inferTrackFromCourse(activeCourse));
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [showProblemList, setShowProblemList] = useState(true);

  const [selectedId, setSelectedId] = useState(null);
  const [leftTab, setLeftTab] = useState('statement'); // statement | submissions
  const [code, setCode] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [runningMode, setRunningMode] = useState(null); // null | 'sample' | 'submit'
  const [runResult, setRunResult] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .getPracticeProblems()
      .then((res) => {
        setProblems(res.problems || []);
        setSubmissions(res.submissions || {});
        setTotalBankCount(res.totalBankCount || res.problems?.length || 30);
        setSolvedCount(res.solvedCount || 0);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      if (levelFilter !== 'All' && p.level !== levelFilter) return false;
      if (trackFilter !== 'All' && p.track !== trackFilter) return false;
      const isSolved = Boolean(submissions[p.id]?.allPassed);
      if (statusFilter === 'Solved' && !isSolved) return false;
      if (statusFilter === 'Unsolved' && isSolved) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.prompt.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [problems, submissions, levelFilter, trackFilter, statusFilter, search]);

  const activeProblem = useMemo(() => {
    if (selectedId) {
      const found = filtered.find((p) => p.id === selectedId) || problems.find((p) => p.id === selectedId);
      if (found) return found;
    }
    return filtered[0] || problems[0] || null;
  }, [selectedId, filtered, problems]);

  useEffect(() => {
    if (!activeProblem) return;
    const saved = submissions[activeProblem.id];
    setCode(saved?.code || activeProblem.starterCode || '');
    setShowHint(false);
    setRunResult(null);
  }, [activeProblem?.id]);

  async function handleRun(mode = 'sample') {
    if (!activeProblem || runningMode) return;
    setRunningMode(mode);
    setRunResult(null);
    try {
      const res = await api.runPracticeCode({
        problemId: activeProblem.id,
        courseId: activeCourse?.id || null,
        code,
        mode,
      });
      setRunResult(res);
      if (res.submissions) {
        setSubmissions(res.submissions);
        setSolvedCount(Object.values(res.submissions).filter((s) => s.allPassed).length);
      }
    } catch (err) {
      setRunResult({ compileError: err.message, passedCount: 0, totalCount: 0, results: [] });
    } finally {
      setRunningMode(null);
    }
  }

  const pct = Math.round((solvedCount / Math.max(1, totalBankCount)) * 100);
  const currentIdx = filtered.findIndex((p) => p.id === activeProblem?.id);

  return (
    <div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Top IDE Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-white">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
              <Code2 className="w-3.5 h-3.5" /> Industry Coding Arena ({totalBankCount} Problems)
            </span>
            {activeCourse && (
              <span className="px-3 py-1 rounded-full bg-white/15 border-2 border-white/30 text-xs font-extrabold">
                Quest: {activeCourse.title} ({activeCourse.level})
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">LeetCode / HackerRank Practice Studio</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowProblemList((v) => !v)}
            className="tactile-btn bg-sky text-ink px-3.5 py-2 text-xs font-extrabold cursor-pointer"
          >
            {showProblemList ? 'Hide Problem List' : `Problem List (${filtered.length})`}
          </button>
          <div className="tactile-card bg-surface text-ink px-4 py-2 min-w-[180px] space-y-1">
            <div className="flex items-center justify-between text-[11px] font-extrabold">
              <span>Solved</span>
              <span>
                {solvedCount} / {totalBankCount} ({pct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-sky/40 rounded-full border border-ink overflow-hidden">
              <div className="h-full bg-green" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Problem Filter Drawer */}
      {showProblemList && (
        <div className="tactile-card p-4 text-ink space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search industry problems (Two Sum, LRU, Token Bucket...)"
                className="tactile-input w-full pl-9 pr-3 py-2 text-xs font-bold"
              />
            </div>

            <select
              aria-label="Filter by level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="tactile-input px-3 py-2 text-xs font-extrabold bg-white cursor-pointer"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  Level: {l}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by track"
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
              className="tactile-input px-3 py-2 text-xs font-extrabold bg-white cursor-pointer"
            >
              {TRACKS.map((t) => (
                <option key={t} value={t}>
                  Track: {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="tactile-input px-3 py-2 text-xs font-extrabold bg-white cursor-pointer"
            >
              <option value="All">Status: All</option>
              <option value="Solved">Solved</option>
              <option value="Unsolved">Unsolved</option>
            </select>
          </div>

          {loading ? (
            <div className="py-4 text-center text-xs font-bold text-muted">
              <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-violet" /> Loading problems...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[220px] overflow-y-auto pr-1">
              {filtered.map((p) => {
                const isSolved = Boolean(submissions[p.id]?.allPassed);
                const isActive = activeProblem?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`text-left rounded-xl border-2 border-ink p-2.5 flex items-center justify-between gap-2 cursor-pointer ${
                      isActive ? 'bg-yellow' : isSolved ? 'bg-green/20' : 'bg-sky/20 hover:bg-sky/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-xs truncate">{p.title}</p>
                      <p className="text-[10px] font-bold text-muted">
                        {p.track} • {p.level} • {p.testCases.length} tests
                      </p>
                    </div>
                    {isSolved && <CheckCircle2 className="w-4 h-4 text-green shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Split-Pane LeetCode / HackerRank IDE */}
      {activeProblem && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Pane: Full Problem Statement, Constraints, Sample I/O */}
          <div className="lg:col-span-6 tactile-card-lg bg-surface text-ink p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-ink/10">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setLeftTab('statement')}
                    className={`px-3 py-1 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      leftTab === 'statement' ? 'bg-yellow' : 'bg-white'
                    }`}
                  >
                    Problem Statement
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftTab('submissions')}
                    className={`px-3 py-1 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      leftTab === 'submissions' ? 'bg-yellow' : 'bg-white'
                    }`}
                  >
                    Submission Status
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentIdx <= 0}
                    onClick={() => setSelectedId(filtered[currentIdx - 1]?.id)}
                    className="p-1.5 rounded-lg border-2 border-ink bg-white disabled:opacity-40 cursor-pointer"
                    aria-label="Previous problem"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentIdx < 0 || currentIdx + 1 >= filtered.length}
                    onClick={() => setSelectedId(filtered[currentIdx + 1]?.id)}
                    className="p-1.5 rounded-lg border-2 border-ink bg-white disabled:opacity-40 cursor-pointer"
                    aria-label="Next problem"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {leftTab === 'statement' ? (
                <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold">
                        {activeProblem.track}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border-2 border-ink text-[11px] font-extrabold ${
                          activeProblem.level === 'Beginner'
                            ? 'bg-green'
                            : activeProblem.level === 'Intermediate'
                            ? 'bg-yellow'
                            : 'bg-pink'
                        }`}
                      >
                        {activeProblem.level}
                      </span>
                      {(activeProblem.companyTags || []).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-white border border-ink text-[10px] font-extrabold text-muted"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold">{activeProblem.title}</h2>
                  </div>

                  <p className="text-sm font-semibold text-ink/90 leading-relaxed">
                    {activeProblem.prompt}
                  </p>

                  {/* Input / Output Format */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border-2 border-ink bg-sky/20 p-3">
                      <p className="font-extrabold uppercase text-[10px] text-muted">Input Format</p>
                      <p className="font-bold mt-1">{activeProblem.inputFormat}</p>
                    </div>
                    <div className="rounded-xl border-2 border-ink bg-sky/20 p-3">
                      <p className="font-extrabold uppercase text-[10px] text-muted">Output Format</p>
                      <p className="font-bold mt-1">{activeProblem.outputFormat}</p>
                    </div>
                  </div>

                  {/* Sample Input / Output */}
                  {activeProblem.sampleIO && (
                    <div className="rounded-2xl border-2 border-ink bg-ink text-white p-4 space-y-1.5 font-mono text-xs">
                      <p className="text-yellow font-extrabold font-sans uppercase text-[11px]">
                        Sample Example
                      </p>
                      <p>
                        <span className="text-sky">Input:</span> {activeProblem.sampleIO.input}
                      </p>
                      <p>
                        <span className="text-green">Output:</span> {activeProblem.sampleIO.output}
                      </p>
                      {activeProblem.sampleIO.explanation && (
                        <p className="text-white/80 font-sans pt-1">
                          Explanation: {activeProblem.sampleIO.explanation}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Constraints */}
                  {activeProblem.constraints?.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold uppercase text-muted">Constraints</p>
                      <ul className="list-disc pl-5 text-xs font-mono font-bold space-y-0.5 text-ink/85">
                        {activeProblem.constraints.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="tactile-btn bg-white text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-yellow" />
                      {showHint ? 'Hide Hint' : 'Show Hint'}
                    </button>
                    {showHint && (
                      <div className="mt-2 rounded-xl border-2 border-ink bg-yellow/35 p-3 text-xs font-bold">
                        {activeProblem.hint}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions[activeProblem.id] ? (
                    <div className="rounded-2xl border-2 border-ink bg-sky/25 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-extrabold">
                        <span>
                          Status:{' '}
                          {submissions[activeProblem.id].allPassed ? 'Accepted' : 'Partial / Failed'}
                        </span>
                        <span>
                          {submissions[activeProblem.id].passedCount} /{' '}
                          {submissions[activeProblem.id].totalCount} Tests Passed
                        </span>
                      </div>
                      <p className="text-muted font-bold">
                        Last submitted:{' '}
                        {new Date(submissions[activeProblem.id].submittedAt).toLocaleString()}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs font-bold text-muted">
                      No submissions yet for this problem. Click &ldquo;Submit All&rdquo; to record your attempt.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Code Editor + Test Case Console */}
          <div className="lg:col-span-6 tactile-card-lg bg-surface text-ink p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-muted inline-flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-violet" /> JavaScript (Node VM Sandbox)
              </span>
              <button
                type="button"
                onClick={() => setCode(activeProblem.starterCode)}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-muted hover:text-ink cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Code
              </button>
            </div>

            <textarea
              rows={12}
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-2xl border-3 border-ink bg-ink text-yellow font-mono text-xs sm:text-sm p-4 focus:outline-none leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-bold text-muted">
                {activeProblem.testCases.filter((t) => t.isSample !== false).length} sample •{' '}
                {activeProblem.testCases.length} total test cases
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={Boolean(runningMode)}
                  onClick={() => handleRun('sample')}
                  className="tactile-btn bg-sky text-ink px-4 py-2.5 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {runningMode === 'sample' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-ink" />
                  )}
                  Run Sample
                </button>
                <button
                  type="button"
                  disabled={Boolean(runningMode)}
                  onClick={() => handleRun('submit')}
                  className="tactile-btn bg-green text-ink px-5 py-2.5 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {runningMode === 'submit' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Submit All Tests
                </button>
              </div>
            </div>

            {runResult && (
              <div className="space-y-2.5 pt-3 border-t-2 border-ink/15">
                {runResult.compileError ? (
                  <div className="rounded-xl border-2 border-ink bg-pink/20 p-3 text-xs font-extrabold">
                    Runtime / Syntax Error: {runResult.compileError}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                      <span>
                        {runResult.mode === 'sample' ? 'Sample Run' : 'Submission'}:{' '}
                        {runResult.passedCount} / {runResult.totalCount} passed
                      </span>
                      <div className="flex items-center gap-2">
                        {runResult.runtimeMs !== undefined && (
                          <span className="text-muted">{runResult.runtimeMs} ms</span>
                        )}
                        {runResult.allPassed && (
                          <span className="px-2.5 py-0.5 rounded-full bg-green border-2 border-ink">
                            Accepted
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
                      {(runResult.results || []).map((tc, i) => (
                        <div
                          key={i}
                          className={`rounded-xl border-2 border-ink px-3 py-2 text-xs flex items-start gap-2 ${
                            tc.passed ? 'bg-green/20' : 'bg-pink/15'
                          }`}
                        >
                          {tc.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-green shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-pink shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 font-bold">
                            <p className="font-extrabold">
                              Test {i + 1}: {tc.description}
                            </p>
                            {!tc.passed && (
                              <p className="text-muted font-mono">
                                Expected {JSON.stringify(tc.expected)}, got {JSON.stringify(tc.actual)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
