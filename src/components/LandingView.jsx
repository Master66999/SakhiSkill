import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  Globe,
  Layers,
  Menu,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from 'lucide-react';

const SHOWCASE_TABS = [
  {
    id: 'voice',
    label: 'Voice AI Tutor',
    badge: '11 Languages + Socratic',
    title: 'Ask doubts out loud in your mother tongue',
    desc: 'Speak naturally in Hindi, Marathi, Tamil, Bengali, Telugu, or English. Toggle Socratic Mode so the AI guides you with hints instead of spoiling the answer.',
    points: ['Saaras v4 Speech-to-Text', 'Bulbul v4 Voice Playback', 'Socratic & Feynman Modes'],
    accent: 'bg-pink',
    icon: Mic,
  },
  {
    id: 'practice',
    label: '106+ Coding Arena',
    badge: 'Quest-Matched',
    title: 'Write code and pass real test cases',
    desc: 'Every Quest unlocks Beginner, Intermediate, and Advanced coding challenges with a built-in sandboxed test runner and instant pass/fail diagnostics.',
    points: ['106+ Curated Problems', 'Automated Test Cases', 'Per-Quest Progress Tracking'],
    accent: 'bg-sky',
    icon: Code2,
  },
  {
    id: 'interview',
    label: 'Video & Mic Interview',
    badge: 'Live Green Room',
    title: 'Rehearse real interviews before the big day',
    desc: 'Test your camera and mic in the Green Room, answer role-specific questions by voice or text, and receive an instant /10 rubric score and hiring verdict.',
    points: ['Live Camera & Mic Check', 'Role & Seniority Presets', 'Strengths & Sample Answers'],
    accent: 'bg-yellow',
    icon: Video,
  },
  {
    id: 'certs',
    label: 'Notes & Certificates',
    badge: 'Proof of Skill',
    title: 'Turn any syllabus into a verified credential',
    desc: 'Paste your lecture notes or job description to build a custom Quest, review with interleaved flashcards, and claim a publicly verifiable certificate.',
    points: ['Notes-to-Quest Generator', 'Interleaved Flashcards', 'Public /verify Certificate IDs'],
    accent: 'bg-green',
    icon: ShieldCheck,
  },
];

const LANGUAGES_LIST = [
  'English',
  'हिन्दी',
  'मराठी',
  'தமிழ்',
  'తెలుగు',
  'বাংলা',
  'ಕನ್ನಡ',
  'ગુજરાતી',
  'ਪੰਜਾਬੀ',
  'മലയാളം',
  'ଓଡ଼ିଆ',
];

export default function LandingView({ onGetStarted }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState('voice');

  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeShowcase) || SHOWCASE_TABS[0];
  const CurrentIcon = currentTab.icon;

  return (
    <div className="min-h-screen bg-[#F7F5FF] text-ink flex flex-col">
      {/* Crisp Sticky Top Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b-3 border-ink">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/skillsaathi-logo.jpg"
              alt="SkillSaathi logo"
              className="w-10 h-10 rounded-xl border-2 border-ink object-cover shadow-[0_2px_0_#17123A]"
            />
            <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
              SkillSaathi
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-extrabold text-muted">
            <a href="#showcase" className="hover:text-violet transition-colors">
              Platform
            </a>
            <a href="#languages" className="hover:text-violet transition-colors">
              Languages
            </a>
            <a href="#outcomes" className="hover:text-violet transition-colors">
              Outcomes
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onGetStarted('login')}
              className="px-4 py-2 rounded-xl text-sm font-extrabold text-ink hover:bg-sky/40 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onGetStarted('register')}
              className="tactile-btn bg-violet text-white px-4 py-2 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Start Free <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="sm:hidden p-2 rounded-xl border-2 border-ink bg-yellow cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden border-t-2 border-ink bg-white px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-extrabold">
              <a
                href="#showcase"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-ink"
              >
                Platform
              </a>
              <a
                href="#languages"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-ink"
              >
                11 Languages
              </a>
              <a
                href="#outcomes"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 text-ink"
              >
                Outcomes
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t-2 border-ink/10">
              <button
                type="button"
                onClick={() => onGetStarted('login')}
                className="tactile-btn bg-sky text-ink py-2.5 text-xs font-extrabold cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onGetStarted('register')}
                className="tactile-btn bg-yellow text-ink py-2.5 text-xs font-extrabold cursor-pointer"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Editorial Light Hero */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 pb-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold shadow-[0_2px_0_#17123A]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Multilingual AI Learning + Coding + Mock Interviews</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.06] tracking-tight text-ink">
            Learn by doing.{' '}
            <span className="bg-violet text-white px-2.5 py-0.5 rounded-2xl inline-block mt-1">
              Speak &amp; Code
            </span>{' '}
            to mastery.
          </h1>

          <p className="text-base sm:text-lg text-muted max-w-xl leading-relaxed font-semibold">
            Built for learners who want real outcomes—not passive videos. Build custom quests from any topic or syllabus, practice 106+ coding problems, and ace live AI video interviews.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => onGetStarted('register')}
              className="tactile-btn bg-violet text-white px-6 py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-yellow text-yellow" />
              Create Free Account
            </button>
            <button
              type="button"
              onClick={() => onGetStarted('login')}
              className="tactile-btn bg-white text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Sign In
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 max-w-md">
            <div className="rounded-2xl border-2 border-ink bg-white p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-violet">11</p>
              <p className="text-[11px] font-bold text-muted">Languages</p>
            </div>
            <div className="rounded-2xl border-2 border-ink bg-white p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-violet">106+</p>
              <p className="text-[11px] font-bold text-muted">Code Tests</p>
            </div>
            <div className="rounded-2xl border-2 border-ink bg-white p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-violet">24/7</p>
              <p className="text-[11px] font-bold text-muted">AI Interviewer</p>
            </div>
          </div>
        </div>

        {/* Phone / Studio Mockup Card */}
        <div className="lg:col-span-5">
          <div className="tactile-card-lg bg-ink text-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-pink" />
                <span className="w-3 h-3 rounded-full bg-yellow" />
                <span className="w-3 h-3 rounded-full bg-green" />
              </div>
              <span className="text-[11px] font-extrabold text-sky">SkillSaathi Studio</span>
            </div>

            <div className="rounded-2xl bg-violet p-4 border-2 border-white/20 space-y-2">
              <span className="px-2.5 py-0.5 rounded-full bg-yellow text-ink text-[10px] font-extrabold">
                Active Quest
              </span>
              <p className="text-lg font-extrabold">System Design &amp; Caching</p>
              <p className="text-xs text-white/85">
                &ldquo;Explain cache-aside in your own words...&rdquo;
              </p>
            </div>

            <div className="rounded-2xl bg-white/10 p-4 border-2 border-white/15 space-y-2 font-mono text-xs">
              <p className="text-green font-bold">✓ Test 1: solve(2, 3) === 5</p>
              <p className="text-green font-bold">✓ Test 2: solve(-4, 10) === 6</p>
              <p className="text-yellow font-bold">★ +50 XP • Streak: 5 days</p>
            </div>

            <div className="flex items-center justify-between bg-green text-ink rounded-2xl p-3.5 border-2 border-white font-extrabold text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-4 h-4" /> AI Interview Verdict: Strong Hire
              </span>
              <span>92%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Ink Interactive Showcase Band */}
      <section id="showcase" className="bg-ink text-white py-14 px-4 sm:px-6 border-y-3 border-ink">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-yellow text-ink text-xs font-extrabold">
              Interactive Platform Tour
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold">
              Four Studios. One Unified Learning Flow.
            </h2>
          </div>

          {/* Tab Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {SHOWCASE_TABS.map((tab) => {
              const active = tab.id === activeShowcase;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveShowcase(tab.id)}
                  className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-yellow text-ink border-white shadow-[0_3px_0_#FFFFFF]'
                      : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Showcase Card */}
          <div className="rounded-3xl bg-white text-ink border-3 border-white p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-7 space-y-4">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${currentTab.accent} border-2 border-ink text-xs font-extrabold`}
              >
                <CurrentIcon className="w-3.5 h-3.5" />
                {currentTab.badge}
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold">{currentTab.title}</h3>
              <p className="text-sm sm:text-base text-muted font-medium leading-relaxed">
                {currentTab.desc}
              </p>
              <button
                type="button"
                onClick={() => onGetStarted('register')}
                className="tactile-btn bg-violet text-white px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                Try {currentTab.label} Free <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-5 space-y-2.5">
              {currentTab.points.map((pt) => (
                <div
                  key={pt}
                  className="rounded-2xl border-2 border-ink bg-sky/25 p-3.5 flex items-center gap-2.5 text-sm font-extrabold"
                >
                  <CheckCircle2 className="w-5 h-5 text-green shrink-0" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Languages & Outcomes Section */}
      <section id="languages" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky border-2 border-ink text-xs font-extrabold">
            <Globe className="w-3.5 h-3.5" /> Built for India &amp; Beyond
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold">
            Switch scripts &amp; voice seamlessly across 11 languages
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {LANGUAGES_LIST.map((lang) => (
            <span
              key={lang}
              className="px-4 py-2 rounded-2xl bg-white border-2 border-ink text-sm font-extrabold shadow-[0_3px_0_#17123A]"
            >
              {lang}
            </span>
          ))}
        </div>

        <div id="outcomes" className="tactile-card-lg bg-violet text-white p-7 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 text-yellow text-xs font-extrabold uppercase">
              <Layers className="w-4 h-4" /> Start in 15 Seconds
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Ready to build your first skill quest?
            </h2>
            <p className="text-sm text-white/85 max-w-lg font-medium">
              Works on desktop and mobile—sign up free and jump straight into your personalised dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGetStarted('register')}
            className="tactile-btn bg-yellow text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            Get Started Free <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </section>

      <footer className="mt-auto border-t-3 border-ink bg-white py-5 px-4 text-center text-xs font-extrabold text-muted">
        SkillSaathi — Bolo. Seekho. Level up. • Built for Mobile &amp; Desktop
      </footer>
    </div>
  );
}
