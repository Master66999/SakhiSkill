import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { api } from '../api/client.js';

export default function AdminConsoleView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadOverview() {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="tactile-card p-8 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-violet mx-auto" />
          <p className="text-sm font-bold text-muted">Loading Admin &amp; AI Quality Console...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="tactile-card p-8 text-center space-y-3">
          <Shield className="w-8 h-8 text-pink mx-auto" />
          <h2 className="text-xl font-extrabold text-ink">Admin Console Unavailable</h2>
          <p className="text-sm text-muted">{error || 'Unable to load admin metrics.'}</p>
        </div>
      </div>
    );
  }

  const { overview, telemetry } = data;
  const funnelEntries = Object.entries(overview.funnel || {});
  const feedbackEntries = Object.entries(overview.aiQuality?.feedbackByRating || {});

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-white">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
            <Shield className="w-3.5 h-3.5" /> Enterprise Admin &amp; AI Ops
          </span>
          <h1 className="text-3xl font-extrabold mt-2">Platform Overview</h1>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tactile-card p-5 text-ink space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold text-muted uppercase">
            <span>Total Learners</span>
            <Users className="w-4 h-4 text-violet" />
          </div>
          <p className="text-3xl font-extrabold">{overview.users.total}</p>
          <p className="text-xs font-bold text-muted">
            Free: {overview.users.byPlan.free || 0} • Pro: {overview.users.byPlan.pro || 0} • Ent:{' '}
            {overview.users.byPlan.enterprise || 0}
          </p>
        </div>

        <div className="tactile-card p-5 text-ink space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold text-muted uppercase">
            <span>Quests &amp; Lessons</span>
            <BookOpen className="w-4 h-4 text-sky" />
          </div>
          <p className="text-3xl font-extrabold">{overview.learning.totalCourses}</p>
          <p className="text-xs font-bold text-muted">
            {overview.learning.completedLessons} lessons completed
          </p>
        </div>

        <div className="tactile-card p-5 text-ink space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold text-muted uppercase">
            <span>Certificates &amp; Quiz Avg</span>
            <Award className="w-4 h-4 text-green" />
          </div>
          <p className="text-3xl font-extrabold">{overview.learning.totalCertificates}</p>
          <p className="text-xs font-bold text-muted">
            Avg quiz score: {overview.learning.avgQuizScore}%
          </p>
        </div>

        <div className="tactile-card p-5 text-ink space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold text-muted uppercase">
            <span>Cache &amp; AI Ops</span>
            <Activity className="w-4 h-4 text-pink" />
          </div>
          <p className="text-3xl font-extrabold">{telemetry.cache.hitRatePercent}%</p>
          <p className="text-xs font-bold text-muted">
            {telemetry.ai.calls} AI calls • {telemetry.ai.totalTokens} tokens
          </p>
        </div>
      </div>

      {/* Funnel + AI Quality */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-violet" />
            <h2 className="text-xl font-extrabold">Activation Funnel Events</h2>
          </div>
          {funnelEntries.length === 0 ? (
            <p className="text-xs text-muted font-bold">No funnel events recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {funnelEntries.map(([eventName, count]) => (
                <div
                  key={eventName}
                  className="flex items-center justify-between rounded-xl border-2 border-ink bg-sky/25 px-3.5 py-2.5 text-sm font-extrabold"
                >
                  <span>{eventName}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-yellow border-2 border-ink text-xs">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green" />
            <h2 className="text-xl font-extrabold">AI Quality &amp; Circuit Breakers</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {(telemetry.circuitBreakers || []).map((cb) => (
              <span
                key={cb.name}
                className={`px-3 py-1 rounded-full border-2 border-ink text-xs font-extrabold ${
                  cb.state === 'CLOSED' ? 'bg-green/25' : 'bg-pink/30'
                }`}
              >
                {cb.name}: {cb.state} (trips: {cb.totalTrips})
              </span>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase text-muted">Lesson Feedback Summary</p>
            {feedbackEntries.length === 0 ? (
              <p className="text-xs text-muted font-bold">No lesson feedback submitted yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {feedbackEntries.map(([rating, count]) => (
                  <span
                    key={rating}
                    className="px-3 py-1 rounded-xl border-2 border-ink bg-sky/30 text-xs font-extrabold"
                  >
                    {rating}: {count}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
