import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client.js';

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Advanced'];
const TRACKS = ['All', 'Python', 'JavaScript', 'SQL', 'Algorithms', 'System Design'];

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
  const [totalBankCount, setTotalBankCount] = useState(106);
  const [solvedCount, setSolvedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [levelFilter, setLevelFilter] = useState(activeCourse?.level || 'All');
  const [trackFilter, setTrackFilter] = useState(inferTrackFromCourse(activeCourse));
  const [statusFilter, setStatusFilter] = useState('All'); // All | Solved | Unsolved
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [code, setCode] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .getPracticeProblems()
      .then((res) => {
        setProblems(res.problems || []);
        setSubmissions(res.submissions || {});
        setTotalBankCount(res.totalBankCount || res.problems?.length || 106);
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

  async function handleRunTests() {
    if (!activeProblem || running) return;
    setRunning(true);
    setRunResult(null);
    try {
      const res = await api.runPracticeCode({
        problemId: activeProblem.id,
        courseId: activeCourse?.id || null,
        code,
      });
      setRunResult(res);
      if (res.submissions) {
        setSubmissions(res.submissions);
        setSolvedCount(Object.values(res.submissions).filter((s) => s.allPassed).length);
      }
    } catch (err) {
      setRunResult({ compileError: err.message, passedCount: 0, totalCount: 0, results: [] });
    } finally {
      setRunning(false);
    }
  }

  const pct = Math.round((solvedCount / Math.max(1, totalBankCount)) * 100);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
              <Code2 className="w-3.5 h-3.5" /> {totalBankCount}+ Coding Challenges
            </span>
            {activeCourse && (
              <span className="px-3 py-1 rounded-full bg-white/15 border-2 border-white/30 text-xs font-extrabold">
                Quest: {activeCourse.title} ({activeCourse.level})
              </span>
            )}
          </div>
          <h1 className="text-3xl font-extrabold">Coding Practice Arena</h1>
        </div>

        <div className="tactile-card bg-surface text-ink px-4 py-3 min-w-[230px] space-y-1.5">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span>Progress</span>
            <span>
              {solvedCount} / {totalBankCount} ({pct}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-sky/40 rounded-full border-2 border-ink overflow-hidden">
            <div className="h-full bg-green" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="tactile-card p-4 text-ink flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 100+ problems..."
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
        <div className="tactile-card p-10 text-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-violet mx-auto" />
          <p className="text-xs font-bold text-muted">Loading {totalBankCount}+ challenges...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Problem List */}
          <div className="lg:col-span-5 tactile-card p-4 text-ink space-y-2 max-h-[260px] lg:max-h-[600px] overflow-y-auto">
            <p className="text-xs font-extrabold uppercase text-muted px-1">
              Showing {filtered.length} problems
            </p>
            {filtered.length === 0 ? (
              <p className="text-xs text-muted p-4 text-center font-bold">
                No problems match your filters. Try switching Track or Level to &ldquo;All&rdquo;.
              </p>
            ) : (
              filtered.map((p) => {
                const isSolved = Boolean(submissions[p.id]?.allPassed);
                const isActive = activeProblem?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left rounded-2xl border-2 border-ink p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isActive ? 'bg-yellow' : isSolved ? 'bg-green/20 hover:bg-green/30' : 'bg-sky/20 hover:bg-sky/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-xs sm:text-sm truncate">{p.title}</p>
                      <p className="text-[11px] font-bold text-muted">
                        {p.track} • {p.level} • {p.testCases.length} tests
                      </p>
                    </div>
                    {isSolved && <CheckCircle2 className="w-4 h-4 text-green shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Editor & Test Runner */}
          <div className="lg:col-span-7 tactile-card-lg p-5 sm:p-6 text-ink space-y-4">
            {activeProblem ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold">
                        {activeProblem.track}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-yellow border-2 border-ink text-[11px] font-extrabold">
                        {activeProblem.level}
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold">{activeProblem.title}</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="tactile-btn bg-white text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-yellow" />
                    {showHint ? 'Hide Hint' : 'Hint'}
                  </button>
                </div>

                <p className="text-sm font-semibold text-ink/90 leading-relaxed">
                  {activeProblem.prompt}
                </p>

                {showHint && (
                  <div className="rounded-xl border-2 border-ink bg-yellow/35 p-3 text-xs font-bold">
                    Hint: {activeProblem.hint}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-muted">
                    <span>Solution Editor (JS Sandbox Runner)</span>
                    <button
                      type="button"
                      onClick={() => setCode(activeProblem.starterCode)}
                      className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    spellCheck={false}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full rounded-2xl border-3 border-ink bg-ink text-yellow font-mono text-xs sm:text-sm p-4 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted">
                    {activeProblem.testCases.length} automated test cases
                  </span>
                  <button
                    type="button"
                    disabled={running}
                    onClick={handleRunTests}
                    className="tactile-btn bg-green text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {running ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Running Tests...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-ink" /> Run Test Cases
                      </>
                    )}
                  </button>
                </div>

                {runResult && (
                  <div className="space-y-2 pt-2 border-t-2 border-ink/15">
                    {runResult.compileError ? (
                      <div className="rounded-xl border-2 border-ink bg-pink/20 p-3 text-xs font-extrabold">
                        Syntax / Runtime Error: {runResult.compileError}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span>
                            Result: {runResult.passedCount} / {runResult.totalCount} test cases passed
                          </span>
                          {runResult.allPassed && (
                            <span className="px-2.5 py-0.5 rounded-full bg-green border-2 border-ink">
                              All Passed!
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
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
                                <p className="font-extrabold">{tc.description}</p>
                                {!tc.passed && (
                                  <p className="text-muted">
                                    Expected {JSON.stringify(tc.expected)}, got{' '}
                                    {JSON.stringify(tc.actual)}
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
              </>
            ) : (
              <p className="text-sm font-bold text-muted">Select a problem to start coding.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
