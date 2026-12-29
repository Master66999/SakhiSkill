import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Play,
  Square,
  Volume2,
  Loader2,
  Mic,
  Lightbulb,
  RefreshCw,
  Send,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { api, createAudioFromBase64 } from '../api/client.js';
import CodeSandbox from './CodeSandbox.jsx';

const STAGGER_OFFSETS = [
  'lg:-translate-x-5',
  'lg:translate-x-5',
  'lg:translate-x-2',
  'lg:-translate-x-4',
  'lg:translate-x-4',
];

const SAMPLE_QUESTIONS = {
  'mr-IN': '“हे सोप्या भाषेत समजावून सांगाल का?”',
  'hi-IN': '“इसे आसान शब्दों में समझाएं?”',
  'ta-IN': '“இதை எளிமையாக விளக்க முடியுமா?”',
  'bn-IN': '“এটা সহজ ভাষায় বোঝাতে পারবে?”',
  'en-IN': '“Can you explain this simply?”',
};

export default function LessonStudioView({
  course,
  activeLessonId,
  onSelectLesson,
  lessonContents,
  lessonProgress,
  tutorMessages,
  language,
  sarvamConfigured,
  onLessonContentLoaded,
  onLessonCompleted,
  onNewTutorMessages,
  onAskTutor,
  onCreateCourse,
}) {
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [lessonError, setLessonError] = useState('');
  const [exerciseInput, setExerciseInput] = useState('');
  const [checkingExercise, setCheckingExercise] = useState(false);
  const [exerciseFeedback, setExerciseFeedback] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [showObjectives, setShowObjectives] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [lessonStyle, setLessonStyle] = useState('standard'); // standard | codemix
  const [feedbackSent, setFeedbackSent] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [feynmanText, setFeynmanText] = useState('');
  const [feynmanResult, setFeynmanResult] = useState(null);
  const [checkingFeynman, setCheckingFeynman] = useState(false);

  // Bulbul TTS state
  const [ttsState, setTtsState] = useState('idle'); // idle | loading | playing
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [ttsNotice, setTtsNotice] = useState('');
  const audioRef = useRef(null);

  // Embedded right-rail voice tutor state
  const [tutorMicState, setTutorMicState] = useState('idle'); // idle | listening | processing | speaking
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorNotice, setTutorNotice] = useState('');
  const [tutorBusy, setTutorBusy] = useState(false);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const tutorAudioRef = useRef(null);

  const allLessons = course ? course.modules.flatMap((m) => m.lessons) : [];
  const currentLesson = allLessons.find((l) => l.id === activeLessonId) || allLessons[0];
  const currentContent = currentLesson ? lessonContents[currentLesson.id] : null;
  const currentProgress = currentLesson ? lessonProgress[currentLesson.id] : null;

  useEffect(() => {
    return () => {
      stopAllAudio();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (!course || !currentLesson) return;
    setExerciseInput(currentProgress?.exerciseSubmission || '');
    setExerciseFeedback(currentProgress?.exerciseFeedback || '');
    setFeynmanText('');
    setFeynmanResult(null);
    setShowHint(false);
    setMcqAnswers({});
    setTtsNotice('');
    stopAllAudio();

    if (!currentContent || currentContent.language !== language) {
      loadLesson(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course?.id, currentLesson?.id, language]);

  function stopAllAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (tutorAudioRef.current) {
      tutorAudioRef.current.pause();
      tutorAudioRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setTtsState('idle');
    setTutorMicState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }

  async function loadLesson(force = false, styleOverride = lessonStyle) {
    if (!course || !currentLesson) return;
    setLoadingLesson(true);
    setLessonError('');
    try {
      const data = await api.generateLesson(course.id, currentLesson.id, {
        force,
        language,
        style: styleOverride,
      });
      onLessonContentLoaded(currentLesson.id, data.content);
    } catch (err) {
      setLessonError(err.message);
    } finally {
      setLoadingLesson(false);
    }
  }

  async function handleLessonFeedback(rating) {
    if (!course || !currentLesson) return;
    try {
      await api.submitLessonFeedback(currentLesson.id, { courseId: course.id, rating });
      setFeedbackSent(rating);
    } catch {
      // Non-blocking feedback
    }
  }

  async function handleSpacedReview(quality) {
    if (!course || !currentLesson) return;
    try {
      const res = await api.reviewLesson(currentLesson.id, { courseId: course.id, quality });
      setReviewNotice(`Next review scheduled in ${res.review.intervalDays} day(s).`);
    } catch (err) {
      setReviewNotice(err.message);
    }
  }

  async function handleListenLesson() {
    if (!currentContent) return;
    if (ttsState === 'playing') {
      stopAllAudio();
      return;
    }

    if (!sarvamConfigured) {
      setTtsNotice('Bulbul voice playback is disabled in Demo Mode. Add SARVAM_API_KEY in .env.');
      return;
    }

    const spokenText = [
      currentLesson.title,
      currentContent.explanation,
      ...(currentContent.keyTakeaways || []),
    ].join('. ');

    setTtsState('loading');
    setTtsNotice('');
    try {
      const res = await api.synthesizeSpeech({
        text: spokenText,
        languageCode: language,
        pace: ttsSpeed,
      });
      const { audio } = createAudioFromBase64(res.audioBase64, res.mimeType);
      audioRef.current = audio;
      audio.onended = () => setTtsState('idle');
      audio.onerror = () => {
        setTtsState('idle');
        setTtsNotice('Audio playback failed.');
      };
      setTtsState('playing');
      setTtsNotice(`Speaking via Bulbul (${res.speaker})`);
      await audio.play();
    } catch (err) {
      setTtsState('idle');
      setTtsNotice(err.message);
    }
  }

  async function handleCheckExercise() {
    if (!exerciseInput.trim() || !course || !currentLesson) return;
    setCheckingExercise(true);
    try {
      const res = await api.checkExercise(currentLesson.id, {
        courseId: course.id,
        submission: exerciseInput,
        language,
      });
      setExerciseFeedback(res.feedback);
    } catch (err) {
      setExerciseFeedback(`Could not evaluate answer: ${err.message}`);
    } finally {
      setCheckingExercise(false);
    }
  }

  async function handleCompleteLesson() {
    if (!course || !currentLesson) return;
    const checks = currentContent?.knowledgeCheck || [];
    const correctCount = checks.filter((q, idx) => mcqAnswers[idx] === q.correctIndex).length;
    const score = checks.length ? Math.round((correctCount / checks.length) * 100) : null;

    await onLessonCompleted(course.id, currentLesson.id, currentLesson.durationMinutes, score);
    const idx = allLessons.findIndex((l) => l.id === currentLesson.id);
    if (idx !== -1 && idx + 1 < allLessons.length) {
      onSelectLesson(allLessons[idx + 1].id);
    }
  }

  async function sendQuickTutor(text) {
    const clean = (text || tutorQuestion).trim();
    if (!clean || !course || tutorBusy) return;
    setTutorQuestion('');
    setTutorNotice('');
    setTutorBusy(true);
    try {
      const res = await api.sendTutorMessage({
        courseId: course.id,
        lessonId: currentLesson?.id || null,
        message: clean,
        language,
      });
      onNewTutorMessages(course.id, [res.userMessage, res.assistantMessage]);

      if (sarvamConfigured && res.assistantMessage?.content) {
        setTutorMicState('speaking');
        try {
          const tts = await api.synthesizeSpeech({
            text: res.assistantMessage.content,
            languageCode: language,
          });
          const { audio } = createAudioFromBase64(tts.audioBase64, tts.mimeType);
          tutorAudioRef.current = audio;
          audio.onended = () => setTutorMicState('idle');
          await audio.play();
        } catch {
          setTutorMicState('idle');
        }
      }
    } catch (err) {
      setTutorNotice(err.message);
    } finally {
      setTutorBusy(false);
    }
  }

  async function handleTutorMic() {
    if (!sarvamConfigured) {
      setTutorNotice('Voice tutor mic uses Saaras STT and is disabled in Demo Mode. Add SARVAM_API_KEY in .env or type below.');
      return;
    }

    if (tutorMicState === 'speaking') {
      stopAllAudio();
      return;
    }

    if (tutorMicState === 'listening') {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (tutorMicState === 'processing') return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setTutorNotice('Microphone not supported in this browser.');
      return;
    }

    try {
      setTutorNotice('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setTutorMicState('idle');
          return;
        }
        setTutorMicState('processing');
        try {
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (stt.transcript) {
            setTutorMicState('idle');
            await sendQuickTutor(stt.transcript);
          } else {
            setTutorMicState('idle');
            setTutorNotice('Could not detect speech. Try again.');
          }
        } catch (err) {
          setTutorMicState('idle');
          setTutorNotice(err.message);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setTutorMicState('listening');
    } catch {
      setTutorMicState('idle');
      setTutorNotice('Microphone access denied.');
    }
  }

  if (!course) {
    return (
      <div className="tactile-card-lg bg-surface p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-3xl font-extrabold text-ink">No active quest yet</h1>
        <p className="text-sm font-medium text-muted">
          Pick a skill on Home or build a custom quest to unlock your interactive level path.
        </p>
        <button
          type="button"
          onClick={onCreateCourse}
          className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold cursor-pointer"
        >
          Start my quest
        </button>
      </div>
    );
  }

  const latestReply = [...tutorMessages].reverse().find((m) => m.role === 'assistant');
  const latestUserQ = [...tutorMessages].reverse().find((m) => m.role === 'user');
  const samplePrompt =
    latestUserQ?.content ||
    SAMPLE_QUESTIONS[language] ||
    SAMPLE_QUESTIONS['en-IN'];

  let flatIndex = 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-10">
      {/* LEFT COLUMN: Sky Quest Level Path (stacks above lesson on mobile) */}
      <aside
        aria-label="Quest level path"
        className="lg:col-span-3 tactile-card-lg bg-sky p-5 text-ink"
      >
        <h2 className="text-xl font-extrabold text-center text-ink mb-5">
          {course.skill} quest
        </h2>

        <div className="space-y-6">
          {course.modules.map((mod, mIdx) => (
            <div key={mod.id} className="space-y-4">
              {course.modules.length > 1 && (
                <div className="text-center text-xs font-extrabold text-ink/75 bg-white/60 border-2 border-ink rounded-full px-3 py-1">
                  Module {mIdx + 1}: {mod.title.replace(/^Module\s*\d+:\s*/i, '')}
                </div>
              )}

              <div className="flex flex-col items-center gap-5">
                {mod.lessons.map((lesson) => {
                  flatIndex += 1;
                  const nodeNum = flatIndex;
                  const isDone = Boolean(lessonProgress[lesson.id]?.completed);
                  const isCurrent = lesson.id === currentLesson?.id;
                  const offset = STAGGER_OFFSETS[(nodeNum - 1) % STAGGER_OFFSETS.length];

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => onSelectLesson(lesson.id)}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`group flex flex-col items-center text-center gap-1.5 cursor-pointer ${offset}`}
                    >
                      <span
                        className={`tactile-circle w-14 h-14 flex items-center justify-center text-lg font-extrabold ${
                          isDone
                            ? 'bg-green text-ink'
                            : isCurrent
                              ? 'bg-yellow text-ink ring-4 ring-white'
                              : 'bg-surface text-ink'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-6 h-6 stroke-[3]" />
                        ) : isCurrent ? (
                          <Play className="w-5 h-5 fill-ink ml-0.5" />
                        ) : (
                          nodeNum
                        )}
                      </span>
                      <span
                        className={`text-xs font-extrabold max-w-[140px] leading-snug ${
                          isCurrent ? 'underline decoration-2 underline-offset-2' : ''
                        }`}
                      >
                        {lesson.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CENTER COLUMN: Lesson Card + Your Turn Exercise Card */}
      <section className="lg:col-span-6 space-y-5 min-w-0">
        {currentLesson && (
          <>
            {/* Lesson Card */}
            <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block bg-sky text-ink border-2 border-ink rounded-full px-3 py-0.5 text-xs font-bold">
                    {course.level} • {currentLesson.durationMinutes} min
                  </span>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-ink leading-tight">
                    {currentLesson.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {language !== 'en-IN' && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = lessonStyle === 'codemix' ? 'standard' : 'codemix';
                        setLessonStyle(next);
                        loadLesson(true, next);
                      }}
                      disabled={loadingLesson}
                      className={`tactile-btn px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        lessonStyle === 'codemix' ? 'bg-yellow text-ink' : 'bg-surface text-ink'
                      }`}
                    >
                      {lessonStyle === 'codemix' ? 'Code-Mix ON' : 'Code-Mix'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => loadLesson(true)}
                    disabled={loadingLesson}
                    title="Regenerate lesson"
                    className="tactile-btn bg-surface text-ink px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLesson ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {loadingLesson && (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-violet mx-auto" />
                  <p className="text-sm font-bold text-muted">
                    Writing your personalised lesson...
                  </p>
                </div>
              )}

              {lessonError && (
                <div className="rounded-2xl bg-pink/15 border-2 border-ink p-4 text-sm font-bold text-ink">
                  {lessonError}
                </div>
              )}

              {!loadingLesson && currentContent && (
                <div className="space-y-5">
                  {/* Concept Explanation */}
                  <div className="text-base font-medium text-ink leading-relaxed whitespace-pre-line max-w-[68ch]">
                    {currentContent.explanation}
                  </div>

                  {/* Practical Examples + Dark Ink Code Block */}
                  {(currentContent.examples || []).map((ex, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="text-sm font-extrabold text-ink">{ex.title}</div>
                      {ex.description && (
                        <p className="text-sm text-muted leading-relaxed">{ex.description}</p>
                      )}
                      {ex.code && (
                        <pre className="rounded-2xl bg-ink text-yellow border-3 border-ink p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed">
                          <code>{ex.code}</code>
                        </pre>
                      )}
                    </div>
                  ))}

                  {/* Interactive In-Browser Sandbox for Coding Skills */}
                  {(/python|javascript|js|web|react|node|code|program/i.test(course.skill) ||
                    (currentContent.examples || []).some((ex) => ex.code)) && (
                    <CodeSandbox
                      skill={course.skill}
                      initialCode={(currentContent.examples || []).find((ex) => ex.code)?.code || ''}
                      onAskWithOutput={(promptText) => {
                        setTutorQuestion(promptText.slice(0, 400));
                      }}
                    />
                  )}

                  {/* Reference Links for Further Study */}
                  {Array.isArray(currentContent.sources) && currentContent.sources.length > 0 && (
                    <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-4 space-y-2">
                      <div className="text-xs font-extrabold text-ink">
                        Reference Links for Further Study
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {currentContent.sources.map((src, i) => (
                          <a
                            key={i}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-surface border-2 border-ink px-3 py-1.5 text-xs font-bold text-violet hover:bg-yellow/40 hover:text-ink transition-colors"
                          >
                            {src.kind && (
                              <span className="px-1.5 py-0.5 rounded-full bg-sky text-ink text-[10px] font-extrabold">
                                {src.kind}
                              </span>
                            )}
                            <span>{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bulbul Listen Controls */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleListenLesson}
                      disabled={ttsState === 'loading'}
                      aria-disabled={!sarvamConfigured}
                      className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {ttsState === 'loading' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : ttsState === 'playing' ? (
                        <Square className="w-4 h-4 fill-ink" />
                      ) : (
                        <Play className="w-4 h-4 fill-ink" />
                      )}
                      {ttsState === 'playing' ? 'Stop' : 'Listen'}
                    </button>

                    <div className="inline-flex items-center gap-1 bg-[#F2F3FA] border-3 border-ink rounded-2xl p-1 shadow-[0_3px_0_#17123A]">
                      {[0.85, 1.0, 1.2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setTtsSpeed(spd)}
                          className={`px-2 py-0.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                            ttsSpeed === spd ? 'bg-ink text-white' : 'text-ink'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>

                    {ttsNotice && (
                      <span className="text-xs font-bold text-muted flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5 text-pink" />
                        {ttsNotice}
                      </span>
                    )}
                  </div>

                  {/* Collapsible Objectives & Key Takeaways */}
                  <div className="pt-2 border-t-2 border-[#E9EBF6]">
                    <button
                      type="button"
                      onClick={() => setShowObjectives((v) => !v)}
                      className="text-xs font-extrabold text-violet inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showObjectives ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      {showObjectives ? 'Hide objectives & takeaways' : 'View objectives & key takeaways'}
                    </button>

                    {showObjectives && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-3.5 space-y-1.5">
                          <div className="font-extrabold text-ink">Objectives</div>
                          <ul className="space-y-1 text-muted list-disc pl-4">
                            {(currentContent.objectives || []).map((o, i) => (
                              <li key={i}>{o}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-2xl bg-sky/45 border-2 border-ink p-3.5 space-y-1.5">
                          <div className="font-extrabold text-ink">Key takeaways</div>
                          <ul className="space-y-1 text-ink list-disc pl-4">
                            {(currentContent.keyTakeaways || []).map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Your Turn Card */}
            {!loadingLesson && currentContent && (
              <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-5">
                {currentContent.exercise && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-2xl font-extrabold text-ink">Your turn</h2>
                      {currentContent.exercise.hint && (
                        <button
                          type="button"
                          onClick={() => setShowHint((v) => !v)}
                          className="text-xs font-extrabold text-violet inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Lightbulb className="w-4 h-4" />
                          {showHint ? 'Hide hint' : 'Hint'}
                        </button>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-muted">
                      {currentContent.exercise.prompt}
                    </p>

                    {showHint && (
                      <div className="rounded-2xl bg-yellow/30 border-2 border-ink p-3 text-xs font-bold text-ink">
                        Hint: {currentContent.exercise.hint}
                      </div>
                    )}

                    <textarea
                      rows={3}
                      value={exerciseInput}
                      onChange={(e) => setExerciseInput(e.target.value)}
                      placeholder="Write your solution or answer here..."
                      className="focus-ink tactile-input w-full p-3.5 text-sm font-medium text-ink placeholder:text-muted/65"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleCheckExercise}
                        disabled={checkingExercise || !exerciseInput.trim()}
                        className="tactile-btn bg-green text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        {checkingExercise && <Loader2 className="w-4 h-4 animate-spin" />}
                        Check my answer
                      </button>
                    </div>

                    {exerciseFeedback && (
                      <div className="rounded-2xl bg-green/20 border-2 border-ink p-4 text-sm font-semibold text-ink whitespace-pre-line">
                        {exerciseFeedback}
                      </div>
                    )}
                  </div>
                )}

                {/* Feynman Teach-Back Mode */}
                <div className="rounded-2xl border-3 border-ink bg-sky/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink">
                      Feynman Teach-Back (Explain like I&apos;m 12)
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-yellow border-2 border-ink text-[11px] font-extrabold">
                      Active Recall
                    </span>
                  </div>
                  <p className="text-xs font-bold text-muted">
                    Explain &ldquo;{currentLesson.title}&rdquo; in plain, jargon-free words. The AI student will spot any gaps!
                  </p>
                  <textarea
                    rows={3}
                    value={feynmanText}
                    onChange={(e) => setFeynmanText(e.target.value)}
                    placeholder="In simple words, this works because..."
                    className="tactile-input w-full p-3 text-sm font-semibold bg-white"
                  />
                  <button
                    type="button"
                    disabled={checkingFeynman || feynmanText.trim().length < 10}
                    onClick={async () => {
                      setCheckingFeynman(true);
                      try {
                        const res = await api.feynmanTeachBack(currentLesson.id, {
                          courseId: course.id,
                          explanation: feynmanText.trim(),
                          language,
                        });
                        setFeynmanResult(res.result);
                      } catch (err) {
                        setFeynmanResult({ error: err.message });
                      } finally {
                        setCheckingFeynman(false);
                      }
                    }}
                    className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {checkingFeynman && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Test My Explanation
                  </button>

                  {feynmanResult && (
                    <div className="rounded-xl border-2 border-ink bg-white p-3.5 text-xs space-y-1.5">
                      {feynmanResult.error ? (
                        <p className="font-bold text-pink">{feynmanResult.error}</p>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-ink">{feynmanResult.praise}</span>
                            <span className="px-2 py-0.5 rounded-full bg-green border-2 border-ink font-extrabold">
                              Clarity: {feynmanResult.clarityScore}/10
                            </span>
                          </div>
                          {feynmanResult.jargonFlags?.length > 0 && (
                            <p className="text-muted font-bold">
                              Jargon to simplify: {feynmanResult.jargonFlags.join(', ')}
                            </p>
                          )}
                          {feynmanResult.missingLinks?.length > 0 && (
                            <p className="text-muted font-bold">
                              Missing step: {feynmanResult.missingLinks.join(' ')}
                            </p>
                          )}
                          <p className="font-extrabold text-violet">
                            Student asks: {feynmanResult.followUpQuestion}
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Quick Knowledge Check */}
                {(currentContent.knowledgeCheck || []).length > 0 && (
                  <div className="pt-4 border-t-2 border-[#E9EBF6] space-y-4">
                    <h3 className="text-lg font-extrabold text-ink">Quick check</h3>
                    {currentContent.knowledgeCheck.map((q, qIdx) => {
                      const chosen = mcqAnswers[qIdx];
                      const answered = chosen !== undefined;
                      return (
                        <div key={qIdx} className="space-y-2">
                          <div className="text-sm font-bold text-ink">
                            {qIdx + 1}. {q.question}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isChosen = chosen === oIdx;
                              const isRight = oIdx === q.correctIndex;
                              let bg = 'bg-[#F6F7FC] text-ink';
                              if (answered) {
                                if (isRight) bg = 'bg-green text-ink';
                                else if (isChosen) bg = 'bg-pink/30 text-ink';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() =>
                                    setMcqAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                  }
                                  className={`tactile-btn text-left text-xs font-bold p-3 cursor-pointer ${bg}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <p className="text-xs font-semibold text-muted">
                              {chosen === q.correctIndex ? 'Correct! ' : 'Explanation: '}
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Lesson Quality Feedback & Spaced Repetition */}
                <div className="pt-3 border-t-2 border-[#E9EBF6] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-muted mr-1">Lesson pace:</span>
                    {[
                      { id: 'too_easy', label: 'Too easy' },
                      { id: 'just_right', label: 'Just right' },
                      { id: 'too_hard', label: 'Too hard' },
                    ].map((fb) => (
                      <button
                        key={fb.id}
                        type="button"
                        onClick={() => handleLessonFeedback(fb.id)}
                        className={`px-2.5 py-1 rounded-full border-2 border-ink text-[11px] font-bold cursor-pointer ${
                          feedbackSent === fb.id ? 'bg-green text-ink' : 'bg-[#F6F7FC] text-ink'
                        }`}
                      >
                        {fb.label}
                      </button>
                    ))}
                  </div>

                  {currentProgress?.completed && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-muted mr-1">Review recall:</span>
                      {[
                        { q: 1, label: 'Hard (1d)' },
                        { q: 3, label: 'Good (3d)' },
                        { q: 5, label: 'Easy (7d+)' },
                      ].map((r) => (
                        <button
                          key={r.q}
                          type="button"
                          onClick={() => handleSpacedReview(r.q)}
                          className="px-2.5 py-1 rounded-full border-2 border-ink bg-sky/40 hover:bg-sky text-[11px] font-bold text-ink cursor-pointer"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {reviewNotice && (
                  <div className="text-xs font-bold text-violet">{reviewNotice}</div>
                )}

                {/* Mark Complete & Next */}
                <div className="pt-3 border-t-2 border-[#E9EBF6] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted">
                    {currentProgress?.completed
                      ? 'Completed! Jump to any node or continue.'
                      : 'Finish this lesson to unlock the next node.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCompleteLesson}
                    className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {currentProgress?.completed ? 'Next lesson' : 'Mark complete & continue'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* RIGHT COLUMN: Stuck? Just ask. Voice Tutor */}
      <aside
        aria-label="Voice tutor quick help"
        className="lg:col-span-3 tactile-card-lg bg-surface p-5 sm:p-6 text-center space-y-5 lg:sticky lg:top-4"
      >
        <h2 className="text-2xl font-extrabold text-ink">Stuck? Just ask.</h2>

        <div className="rounded-2xl bg-[#EEF0FF] px-4 py-2.5 text-xs font-bold text-ink leading-snug">
          {samplePrompt}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="p-3 rounded-full bg-pink/25 inline-flex items-center justify-center">
            <button
              type="button"
              onClick={handleTutorMic}
              aria-label={
                tutorMicState === 'listening'
                  ? 'Stop listening'
                  : tutorMicState === 'speaking'
                    ? 'Stop tutor audio'
                    : 'Tap and speak to ask your tutor'
              }
              className={`tactile-circle w-20 h-20 bg-pink text-ink flex items-center justify-center cursor-pointer ${
                tutorMicState === 'listening' ? 'mic-listening' : ''
              }`}
            >
              {tutorMicState === 'processing' || tutorBusy ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : tutorMicState === 'listening' || tutorMicState === 'speaking' ? (
                <Square className="w-7 h-7 fill-ink" />
              ) : (
                <Mic className="w-8 h-8 stroke-[2.5]" />
              )}
            </button>
          </div>

          <div className="text-sm font-extrabold text-ink">
            {tutorMicState === 'listening'
              ? 'Listening...'
              : tutorMicState === 'processing'
                ? 'Processing...'
                : tutorMicState === 'speaking'
                  ? 'Speaking... tap to stop'
                  : 'Tap and speak'}
          </div>
        </div>

        {tutorNotice && (
          <div className="rounded-xl bg-yellow/35 border-2 border-ink p-2.5 text-xs font-bold text-ink text-left">
            {tutorNotice}
          </div>
        )}

        {latestReply && (
          <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-3.5 text-left text-xs font-semibold text-ink leading-relaxed max-h-44 overflow-y-auto">
            {latestReply.content}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuickTutor();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={tutorQuestion}
            onChange={(e) => setTutorQuestion(e.target.value)}
            placeholder="or type a doubt..."
            className="focus-ink flex-1 min-w-0 rounded-xl border-2 border-ink px-3 py-2 text-xs font-bold text-ink"
          />
          <button
            type="submit"
            disabled={tutorBusy || !tutorQuestion.trim()}
            aria-label="Send question to tutor"
            className="tactile-btn bg-yellow text-ink p-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <button
          type="button"
          onClick={() => onAskTutor(currentLesson?.id)}
          className="text-xs font-extrabold text-violet underline underline-offset-2 cursor-pointer"
        >
          Open full Tutor chat
        </button>
      </aside>
    </div>
  );
}
