import React, { useState } from 'react';
import { Globe, LogOut, User, X } from 'lucide-react';

const NAV_LINKS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'home', label: 'Voice' },
  { id: 'learn', label: 'Learn' },
  { id: 'tutor', label: 'Tutor' },
  { id: 'interview', label: 'Interview' },
  { id: 'quiz', label: 'Quiz' },
];

export default function TopNav({
  activeTab,
  onSelectTab,
  languages,
  language,
  onChangeLanguage,
  sarvamConfigured,
  user,
  onLogout,
  onOpenAccount,
}) {
  const [showStatusInfo, setShowStatusInfo] = useState(false);

  const navItems =
    user?.role === 'admin'
      ? [...NAV_LINKS, { id: 'admin', label: 'Admin' }]
      : NAV_LINKS;

  return (
    <header className="w-full px-4 desk:px-8 pt-4 pb-2 relative z-30">
      <div className="w-full flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-yellow cursor-pointer leading-none shrink-0"
        >
          SkillSaathi
        </button>

        {/* Nav Links + Language Switcher + Mode Pill */}
        <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 sm:gap-4 min-w-0 max-w-full">
          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-sm sm:text-[15px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface text-ink border-3 border-ink shadow-[0_3px_0_#17123A]'
                      : 'text-white hover:text-yellow border-3 border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Language Switcher */}
          <label className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/20 text-white rounded-full px-2.5 sm:px-3 py-1.5 border-2 border-white/45 text-xs font-bold cursor-pointer max-w-[140px] sm:max-w-none">
            <Globe className="w-3.5 h-3.5 text-yellow shrink-0" aria-hidden="true" />
            <span className="sr-only">Learning language</span>
            <select
              aria-label="Learning language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer truncate min-w-0 w-full [&>option]:text-ink [&>option]:bg-white"
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName} ({lang.name})
                </option>
              ))}
            </select>
          </label>

          {/* Demo / Live Mode Pill */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowStatusInfo((v) => !v)}
              aria-expanded={showStatusInfo}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                sarvamConfigured
                  ? 'bg-green text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                  : 'border-2 border-dashed border-white/75 text-white hover:bg-white/10'
              }`}
            >
              {sarvamConfigured ? 'Live Sarvam AI' : 'Demo mode'}
            </button>

            {showStatusInfo && (
              <div
                role="dialog"
                aria-label="AI connection status"
                className="absolute right-0 mt-2 w-72 tactile-card p-4 text-ink z-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-extrabold text-sm">
                    {sarvamConfigured ? 'Sarvam AI is Live' : 'Demo Mode Active'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStatusInfo(false)}
                    aria-label="Close status details"
                    className="p-0.5 rounded-lg hover:bg-sky/50 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  {sarvamConfigured
                    ? 'Connected to Sarvam-105B (lessons & quizzes), Sarvam-105B-Conversations (tutor), Saaras v4 (speech-to-text), and Bulbul v4 (text-to-speech).'
                    : 'SARVAM_API_KEY is missing in .env. Roadmaps, lessons, and quizzes show clearly labelled sample content, and live voice STT/TTS is disabled until a key is added.'}
                </p>
              </div>
            )}
          </div>

          {/* User Profile & Logout */}
          {user && (
            <div className="inline-flex items-center gap-1.5 bg-surface text-ink rounded-full pl-3 pr-1.5 py-1 border-2 border-ink shadow-[0_2px_0_#17123A]">
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 cursor-pointer hover:text-violet"
                title="Account, Plan & Privacy"
              >
                <User className="w-3.5 h-3.5 text-violet shrink-0" aria-hidden="true" />
                <span className="text-xs font-extrabold max-w-[90px] truncate">
                  {user.name?.split(' ')[0] || 'Learner'}
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Log out"
                aria-label="Log out"
                className="p-1 rounded-full bg-pink/20 hover:bg-pink/40 text-ink transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
