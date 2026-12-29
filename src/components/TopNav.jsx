import React from 'react';
import { Globe, LogOut, User } from 'lucide-react';

const NAV_LINKS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'home', label: 'Voice' },
  { id: 'learn', label: 'Learn' },
  { id: 'practice', label: 'Practice' },
  { id: 'aptitude', label: 'Aptitude' },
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
  user,
  onLogout,
  onOpenAccount,
}) {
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
          className="inline-flex items-center gap-2 text-2xl sm:text-[26px] font-extrabold tracking-tight text-yellow cursor-pointer leading-none shrink-0"
        >
          <img
            src="/skillsaathi-logo.jpg"
            alt="SkillSaathi logo"
            className="w-8 h-8 rounded-xl border-2 border-ink object-cover shadow-[0_2px_0_#17123A]"
          />
          <span>SkillSaathi</span>
        </button>

        {/* Nav Links + Language Switcher + User Profile */}
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4 min-w-0 max-w-full">
          <nav aria-label="Main navigation" className="hidden md:flex flex-wrap items-center gap-1 sm:gap-2">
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

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className={`md:hidden px-2.5 py-1 rounded-full border-2 border-ink text-xs font-extrabold cursor-pointer ${
                activeTab === 'admin' ? 'bg-yellow text-ink' : 'bg-white text-ink'
              }`}
            >
              Admin
            </button>
          )}

          {/* User Profile & Logout */}
          {user && (
            <div className="inline-flex items-center gap-1.5 bg-surface text-ink rounded-full pl-2 pr-1.5 py-1 border-2 border-ink shadow-[0_2px_0_#17123A]">
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 cursor-pointer hover:text-violet"
                title="Profile & Settings"
              >
                <span
                  className="w-5 h-5 rounded-full border-2 border-ink flex items-center justify-center text-[10px] font-extrabold text-ink shrink-0"
                  style={{ backgroundColor: user.avatarColor || '#FFD23F' }}
                >
                  {(user.name || 'L').charAt(0).toUpperCase()}
                </span>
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
