import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  Compass,
  Flame,
  Globe,
  Layers,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';

const SCRIPT_BUBBLES = [
  { label: 'सीखो', bg: 'bg-yellow', tilt: '-rotate-3' },
  { label: 'Learn', bg: 'bg-sky', tilt: 'rotate-2' },
  { label: 'शिका', bg: 'bg-green', tilt: '-rotate-2' },
  { label: 'கற்க', bg: 'bg-pink', tilt: 'rotate-3' },
  { label: 'শেখো', bg: 'bg-surface', tilt: '-rotate-2' },
];

const FEATURES = [
  {
    title: 'Voice-First AI Tutor',
    desc: 'Speak in 11 Indian languages with Saaras STT & Bulbul TTS, or toggle Socratic Mode for guided discovery.',
    tag: 'Voice + Socratic',
    bg: 'bg-pink',
    icon: Mic,
  },
  {
    title: '106+ Coding Challenges',
    desc: 'Practice Beginner to Advanced problems tailored to your Quest with instant automated test-case verification.',
    tag: 'Test Runner',
    bg: 'bg-sky',
    icon: Code2,
  },
  {
    title: 'AI Video & Mic Interviews',
    desc: 'Test your camera & mic in the Green Room, answer role-specific questions, and get instant /10 rubric feedback.',
    tag: 'Live Green Room',
    bg: 'bg-yellow',
    icon: Video,
  },
  {
    title: 'Feynman Teach-Back',
    desc: 'Explain concepts in plain words to an AI beginner that catches jargon, missing steps, and scores clarity.',
    tag: 'Learning Science',
    bg: 'bg-green',
    icon: Sparkles,
  },
  {
    title: 'Notes-to-Quest & Flashcards',
    desc: 'Paste your syllabus or study notes to generate a custom roadmap, plus interleaved active-recall flashcards.',
    tag: 'Active Recall',
    bg: 'bg-surface',
    icon: Layers,
  },
  {
    title: 'Verified Certificates',
    desc: 'Complete every lesson in a quest to unlock shareable certificates with public verification IDs.',
    tag: 'Proof of Skill',
    bg: 'bg-sky',
    icon: ShieldCheck,
  },
];

const STEPS = [
  {
    num: '1',
    title: 'Pick a Skill or Paste Notes',
    desc: 'Choose Python, SQL, System Design, or paste your own syllabus to build a personalised roadmap in seconds.',
    bg: 'bg-yellow',
  },
  {
    num: '2',
    title: 'Learn, Code & Teach Back',
    desc: 'Listen to lessons, solve coding test cases, flip interleaved flashcards, and explain concepts with Feynman mode.',
    bg: 'bg-sky',
  },
  {
    num: '3',
    title: 'Ace Interviews & Earn Badges',
    desc: 'Practice in the Video & Mic AI Interview room, track your streak, and claim verified completion certificates.',
    bg: 'bg-green',
  },
];

export default function LandingView({ onGetStarted }) {
  return (
    <div className="min-h-screen bg-violet text-white flex flex-col">
      {/* Top Navbar */}
      <header className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-yellow">
            SkillSaathi
          </span>
          <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full bg-white/15 border border-white/30 text-[11px] font-extrabold">
            Bolo. Seekho. Level up.
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-white/90">
          <a href="#features" className="hover:text-yellow transition-colors">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-yellow transition-colors">
            How it works
          </a>
          <a href="#languages" className="hover:text-yellow transition-colors">
            11 Languages
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onGetStarted('login')}
            className="tactile-btn bg-surface text-ink px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onGetStarted('register')}
            className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Get Started Free <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-6">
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

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.06] tracking-tight">
            Master Any Skill in{' '}
            <span className="text-yellow">Your Own Language.</span>
          </h1>

          <p className="text-base sm:text-lg text-white/90 max-w-xl leading-relaxed font-medium">
            SkillSaathi combines a voice-first AI tutor, personalised quest roadmaps, 106+ coding challenges with real test cases, and live video &amp; mic mock interviews.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onGetStarted('register')}
              className="tactile-btn bg-yellow text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-ink" />
              Start Learning Free
            </button>
            <button
              type="button"
              onClick={() => onGetStarted('login')}
              className="tactile-btn bg-sky text-ink px-5 py-3.5 text-sm sm:text-base font-extrabold cursor-pointer"
            >
              Sign In to Dashboard
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-extrabold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-green" /> Free Starter Plan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-yellow" /> 11 Indian Languages
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-pink" /> Streaks &amp; Certificates
            </span>
          </div>
        </div>

        {/* Hero Interactive-Style Preview Card */}
        <div className="lg:col-span-5">
          <div className="tactile-card-lg bg-surface text-ink p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-sky border-2 border-ink text-xs font-extrabold">
                Live Learner Preview
              </span>
              <span className="px-3 py-1 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold">
                Level 4 • 620 XP
              </span>
            </div>

            <div className="rounded-2xl border-3 border-ink bg-sky/25 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm inline-flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-violet" /> System Design Quest
                </span>
                <span className="text-xs font-extrabold text-green">80%</span>
              </div>
              <div className="w-full h-3 bg-white rounded-full border-2 border-ink overflow-hidden">
                <div className="h-full bg-green w-4/5" />
              </div>
              <p className="text-xs font-bold text-muted">
                Next: Caching &amp; Rate Limiting • 106 coding problems unlocked
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border-2 border-ink bg-yellow/45 p-3 space-y-1">
                <Briefcase className="w-4 h-4 text-ink" />
                <p className="font-extrabold">AI Mock Interview</p>
                <p className="text-ink/75 font-bold">Video + Mic Ready</p>
              </div>
              <div className="rounded-2xl border-2 border-ink bg-green/30 p-3 space-y-1">
                <Award className="w-4 h-4 text-ink" />
                <p className="font-extrabold">Verified Certs</p>
                <p className="text-ink/75 font-bold">Public ID Lookup</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onGetStarted('register')}
              className="tactile-btn w-full bg-pink text-ink py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Launch Your First Quest <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Metrics / Trust Bar */}
      <section id="languages" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-4">
        <div className="tactile-card bg-surface text-ink p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-violet">11</p>
            <p className="text-xs font-extrabold text-muted">Indian Languages Supported</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-violet">106+</p>
            <p className="text-xs font-extrabold text-muted">Coding Practice Challenges</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-violet">4</p>
            <p className="text-xs font-extrabold text-muted">Learning-Science AI Modes</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-violet">100%</p>
            <p className="text-xs font-extrabold text-muted">Verifiable Skill Certificates</p>
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section id="features" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
            Everything You Need to Level Up
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold">
            Built on Cognitive Science &amp; Real Practice
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="tactile-card bg-surface text-ink p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className={`w-11 h-11 rounded-2xl ${f.bg} border-3 border-ink flex items-center justify-center`}>
                    <Icon className="w-5 h-5 text-ink" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky/40 border-2 border-ink text-[11px] font-extrabold">
                    {f.tag}
                  </span>
                </div>
                <h3 className="text-xl font-extrabold">{f.title}</h3>
                <p className="text-sm font-medium text-muted leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-3xl sm:text-4xl font-extrabold">How SkillSaathi Works</h2>
          <p className="text-white/85 text-sm sm:text-base">
            From zero to interview-ready in three structured steps.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((s) => (
            <div key={s.num} className="tactile-card bg-surface text-ink p-6 space-y-3">
              <span
                className={`inline-flex w-9 h-9 rounded-full ${s.bg} border-3 border-ink items-center justify-center text-base font-extrabold`}
              >
                {s.num}
              </span>
              <h3 className="text-lg font-extrabold">{s.title}</h3>
              <p className="text-sm text-muted font-medium leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="tactile-card-lg bg-yellow text-ink p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Ready to build real skills?
            </h2>
            <p className="text-sm sm:text-base font-bold text-ink/80 max-w-xl">
              Create your free account in 15 seconds and start your personalised AI learning quest today.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGetStarted('register')}
            className="tactile-btn bg-surface text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <BookOpen className="w-5 h-5" />
            Create Free Account
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t-2 border-white/15 py-6 px-4 text-center text-xs font-bold text-white/80">
        SkillSaathi — Bolo. Seekho. Level up. • Multilingual AI Learning &amp; Interview Studio
      </footer>
    </div>
  );
}
