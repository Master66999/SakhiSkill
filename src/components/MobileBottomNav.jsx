import React from 'react';
import { BookOpen, Brain, Briefcase, Code2, LayoutDashboard, MessageSquare, Trophy } from 'lucide-react';

const MOBILE_TABS = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'practice', label: 'Code', icon: Code2 },
  { id: 'aptitude', label: 'Aptitude', icon: Brain },
  { id: 'interview', label: 'Interview', icon: Briefcase },
  { id: 'tutor', label: 'Tutor', icon: MessageSquare },
];

export default function MobileBottomNav({ activeTab, onSelectTab }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t-3 border-ink px-1.5 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_0_rgba(23,18,58,0.12)]"
    >
      <div className="grid grid-cols-6 gap-1">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-yellow border-ink text-ink shadow-[0_2px_0_#17123A]'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-extrabold mt-0.5 truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
