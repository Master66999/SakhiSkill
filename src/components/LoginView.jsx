import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
  Mic,
  Compass,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client.js';

const SCRIPT_BUBBLES = [
  { label: 'सीखो', bg: 'bg-yellow', tilt: '-rotate-3' },
  { label: 'Learn', bg: 'bg-sky', tilt: 'rotate-2' },
  { label: 'शिका', bg: 'bg-green', tilt: '-rotate-2' },
  { label: 'கற்க', bg: 'bg-pink', tilt: 'rotate-3' },
  { label: 'শেখো', bg: 'bg-surface', tilt: '-rotate-2' },
];

export default function LoginView({
  languages = [],
  defaultLanguage = 'en-IN',
  initialMode = 'login',
  onBack,
  onAuthenticated,
}) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState(defaultLanguage);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name, email, password, preferredLanguage })
          : await api.login({ email, password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    setError('');
    setSubmitting(true);
    const demoEmail = 'learner@skillsaathi.in';
    const demoPassword = 'demo-learner-2026';
    try {
      const res = await api.login({ email: demoEmail, password: demoPassword });
      onAuthenticated(res.user);
    } catch {
      try {
        const res = await api.register({
          name: 'Aarav Learner',
          email: demoEmail,
          password: demoPassword,
          preferredLanguage,
        });
        onAuthenticated(res.user);
      } catch (err2) {
        setError(err2.message || 'Unable to start demo session.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-violet flex flex-col justify-center px-4 sm:px-6 py-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero / Brand Story */}
        <div className="lg:col-span-6 text-white space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {SCRIPT_BUBBLES.map((b) => (
              <span
                key={b.label}
                className={`script-bubble ${b.bg} ${b.tilt} text-ink px-3.5 py-1.5 text-sm font-extrabold`}
              >
                {b.label}
              </span>
            ))}
          </div>

          <div className="space-y-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-yellow hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Landing Page
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <img
                src="/skillsaathi-logo.jpg"
                alt="SkillSaathi logo"
                className="w-10 h-10 rounded-xl border-2 border-ink object-cover shadow-[0_2px_0_#17123A]"
              />
              <p className="text-yellow font-extrabold text-2xl tracking-tight">SkillSaathi</p>
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-[1.08] tracking-tight">
              Bolo. Seekho.
              <br />
              <span className="text-yellow">Level up every day.</span>
            </h1>
            <p className="text-white/90 text-base sm:text-lg max-w-md leading-relaxed">
              Sign in to access your personalised learning dashboard, quest roadmaps, AI voice tutor, and spaced-repetition quizzes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="bg-white/12 border-2 border-white/25 rounded-2xl p-3.5">
              <Mic className="w-5 h-5 text-pink mb-1.5" />
              <p className="font-extrabold text-sm">Voice-first</p>
              <p className="text-xs text-white/80 mt-0.5">Learn in 11 Indian languages</p>
            </div>
            <div className="bg-white/12 border-2 border-white/25 rounded-2xl p-3.5">
              <Compass className="w-5 h-5 text-yellow mb-1.5" />
              <p className="font-extrabold text-sm">Quest Roadmaps</p>
              <p className="text-xs text-white/80 mt-0.5">Step-by-step interactive lessons</p>
            </div>
            <div className="bg-white/12 border-2 border-white/25 rounded-2xl p-3.5">
              <Trophy className="w-5 h-5 text-green mb-1.5" />
              <p className="font-extrabold text-sm">Track Mastery</p>
              <p className="text-xs text-white/80 mt-0.5">Streaks, XP & smart reviews</p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6">
          <div className="tactile-card-lg p-6 sm:p-8 text-ink">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-sky/45 rounded-2xl border-3 border-ink mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-yellow text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-yellow text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-2xl font-extrabold text-ink">
                {mode === 'login' ? 'Welcome back!' : 'Start your learning quest'}
              </h2>
              <p className="text-sm text-muted mt-0.5">
                {mode === 'login'
                  ? 'Sign in to continue your streak and active courses.'
                  : 'Create a free account to save your progress across sessions.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border-3 border-ink bg-pink/15 px-4 py-3 text-sm font-bold text-ink"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-extrabold uppercase tracking-wide text-muted mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="tactile-input w-full pl-10 pr-4 py-3 text-sm font-bold text-ink"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-extrabold uppercase tracking-wide text-muted mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="tactile-input w-full pl-10 pr-4 py-3 text-sm font-bold text-ink"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-extrabold uppercase tracking-wide text-muted mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                    className="tactile-input w-full pl-10 pr-11 py-3 text-sm font-bold text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && languages.length > 0 && (
                <div>
                  <label htmlFor="auth-lang" className="block text-xs font-extrabold uppercase tracking-wide text-muted mb-1.5">
                    Preferred Learning Language
                  </label>
                  <select
                    id="auth-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="tactile-input w-full px-3.5 py-3 text-sm font-bold text-ink bg-white"
                  >
                    {languages.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} ({lang.name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="tactile-btn w-full bg-yellow text-ink py-3.5 px-5 text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign In to Dashboard' : 'Create Account & Start'}
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 pt-5 border-t-2 border-ink/10">
              <button
                type="button"
                disabled={submitting}
                onClick={handleDemoLogin}
                className="tactile-btn w-full bg-sky text-ink py-2.5 px-4 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                Quick Demo Learner Login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
