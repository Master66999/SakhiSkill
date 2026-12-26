import React, { useEffect, useState } from 'react';
import { Sparkles, Loader2, ArrowLeft, ArrowRight, Check } from 'lucide-react';

const PRESET_SKILLS = [
  'Python',
  'SQL',
  'Web dev',
  'Money',
  'Data Analytics',
  'Prompt Engineering',
];

const LEVELS = [
  { id: 'Beginner', desc: 'Starting fresh with simple intuition and guided steps', bg: 'bg-sky' },
  { id: 'Intermediate', desc: 'Know the basics, ready for real projects and patterns', bg: 'bg-yellow' },
  { id: 'Advanced', desc: 'Looking for architecture, edge cases, and mastery', bg: 'bg-green' },
];

const TIME_OPTIONS = [15, 30, 45, 60];

export default function CourseBuilderView({
  languages,
  defaultLanguage,
  initialSkill = '',
  onGenerate,
  isGenerating,
  error,
}) {
  const [step, setStep] = useState(initialSkill ? 2 : 1);
  const [skill, setSkill] = useState(initialSkill || 'Python');
  const [level, setLevel] = useState('Beginner');
  const [goal, setGoal] = useState('Build practical skills I can use right away');
  const [dailyMinutes, setDailyMinutes] = useState(30);
  const [language, setLanguage] = useState(defaultLanguage || 'en-IN');

  useEffect(() => {
    if (initialSkill) {
      setSkill(initialSkill);
      setStep(2);
    }
  }, [initialSkill]);

  useEffect(() => {
    if (defaultLanguage) setLanguage(defaultLanguage);
  }, [defaultLanguage]);

  function handleSubmit(e) {
    e.preventDefault();
    if (!skill.trim() || !goal.trim()) return;
    onGenerate({ skill: skill.trim(), level, goal: goal.trim(), dailyMinutes, language });
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      <div className="text-center space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          Build your learning quest
        </h1>
        <p className="text-sm sm:text-base font-semibold text-white/90">
          3 quick steps to a personalised roadmap in your language.
        </p>
      </div>

      {/* Stepper */}
      <div className="flex items-center justify-center gap-2 sm:gap-3">
        {[
          { num: 1, label: 'Skill' },
          { num: 2, label: 'Level & goal' },
          { num: 3, label: 'Time & language' },
        ].map((item) => {
          const active = step === item.num;
          const done = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`px-3.5 py-1.5 rounded-full border-3 border-ink text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                done
                  ? 'bg-green text-ink shadow-[0_3px_0_#17123A]'
                  : active
                    ? 'bg-yellow text-ink shadow-[0_3px_0_#17123A]'
                    : 'bg-surface text-ink shadow-[0_3px_0_#17123A]'
              }`}
            >
              {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <span>{item.num}.</span>}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-ink">What do you want to learn?</h2>
            <div className="flex flex-wrap gap-2">
              {PRESET_SKILLS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSkill(item)}
                  className={`tactile-btn px-4 py-2 text-sm font-extrabold cursor-pointer ${
                    skill === item ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              placeholder="Or type any skill (e.g., React, Excel, Spoken Hindi)"
              required
              className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-3 text-base font-bold text-ink"
            />
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!skill.trim()}
                onClick={() => setStep(2)}
                className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-3">
              <h2 className="text-2xl font-extrabold text-ink">
                Your level in {skill || 'this skill'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setLevel(lvl.id)}
                    className={`tactile-btn text-left p-4 cursor-pointer ${
                      level === lvl.id ? `${lvl.bg} text-ink` : 'bg-[#F6F7FC] text-ink'
                    }`}
                  >
                    <div className="text-base font-extrabold">{lvl.id}</div>
                    <div className="text-xs font-semibold text-ink/80 mt-1 leading-snug">
                      {lvl.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="goal-input" className="block text-base font-extrabold text-ink">
                What is your goal?
              </label>
              <input
                id="goal-input"
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g., Crack analyst interviews, build my first website"
                required
                className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-3 text-sm font-bold text-ink"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="tactile-btn bg-surface text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!goal.trim()}
                onClick={() => setStep(3)}
                className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div className="space-y-2.5">
              <h2 className="text-2xl font-extrabold text-ink">Daily study time</h2>
              <div className="grid grid-cols-4 gap-2.5">
                {TIME_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDailyMinutes(mins)}
                    className={`tactile-btn py-3 text-sm font-extrabold cursor-pointer ${
                      dailyMinutes === mins ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="lang-select" className="block text-base font-extrabold text-ink">
                Learning & voice language
              </label>
              <select
                id="lang-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="focus-ink tactile-input w-full bg-[#F6F7FC] px-4 py-3 text-sm font-bold text-ink"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} — {lang.name}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="rounded-2xl bg-pink/20 border-2 border-ink px-4 py-3 text-sm font-bold text-ink">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="tactile-btn bg-surface text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Building quest...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Create my quest
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
