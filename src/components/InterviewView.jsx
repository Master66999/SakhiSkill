import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { api } from '../api/client.js';

const PRESET_ROLES = [
  'System Design',
  'Python Backend',
  'React Frontend',
  'SQL & Data',
  'Behavioral / HR',
];

const DIFFICULTIES = ['Junior', 'Mid-Level', 'Senior'];

export default function InterviewView({ language, sarvamConfigured }) {
  const [interviews, setInterviews] = useState([]);
  const [activeInterview, setActiveInterview] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [roleTitle, setRoleTitle] = useState('System Design');
  const [difficulty, setDifficulty] = useState('Mid-Level');
  const [questionCount, setQuestionCount] = useState(3);
  const [answerText, setAnswerText] = useState('');
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [micState, setMicState] = useState('idle'); // idle | listening | processing
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const audioRef = useRef(null);

  useEffect(() => {
    api
      .getInterviews()
      .then((res) => setInterviews(res.interviews || []))
      .catch(() => {});
    return () => {
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      audioRef.current?.pause();
    };
  }, []);

  async function handleStart(e) {
    e?.preventDefault();
    if (!roleTitle.trim()) return;
    setStarting(true);
    setError('');
    try {
      const res = await api.startInterview({
        roleTitle: roleTitle.trim(),
        difficulty,
        language,
        questionCount,
      });
      setActiveInterview(res.interview);
      setCurrentIdx(0);
      setAnswerText('');
      setInterviews((prev) => [res.interview, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }

  async function handleSubmitAnswer(e) {
    e?.preventDefault();
    if (!activeInterview || !answerText.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.submitInterviewAnswer(activeInterview.id, {
        questionIndex: currentIdx,
        answerText: answerText.trim(),
      });
      setActiveInterview(res.interview);
      setInterviews((prev) =>
        prev.map((item) => (item.id === res.interview.id ? res.interview : item))
      );
      setAnswerText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleListenQuestion(text) {
    if (!sarvamConfigured) {
      setError('Bulbul voice playback requires SARVAM_API_KEY in .env.');
      return;
    }
    if (speaking) {
      audioRef.current?.pause();
      setSpeaking(false);
      return;
    }
    setError('');
    try {
      setSpeaking(true);
      const res = await api.synthesizeSpeech({ text, languageCode: language, pace: 1.0 });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch (err) {
      setSpeaking(false);
      setError(err.message);
    }
  }

  async function handleVoiceAnswer() {
    if (!sarvamConfigured) {
      setError('Voice answer transcription uses Saaras STT and requires SARVAM_API_KEY in .env.');
      return;
    }
    if (micState === 'listening') {
      mediaRecorderRef.current?.stop();
      return;
    }
    if (micState === 'processing' || !navigator.mediaDevices?.getUserMedia) return;

    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setMicState('processing');
        try {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (stt.transcript) {
            setAnswerText((prev) => (prev ? `${prev} ${stt.transcript}` : stt.transcript));
          }
        } catch (err) {
          setError(err.message);
        } finally {
          setMicState('idle');
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('listening');
    } catch {
      setError('Microphone permission denied or unavailable.');
      setMicState('idle');
    }
  }

  // Active Interview Room or Final Scorecard
  if (activeInterview) {
    const questions = activeInterview.questions || [];
    const turns = activeInterview.turns || [];
    const isCompleted = activeInterview.status === 'completed';
    const currentQuestion = questions[currentIdx];
    const currentTurn = turns.find((t) => t.questionIndex === currentIdx);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-white">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
              <Briefcase className="w-3.5 h-3.5" /> {activeInterview.roleTitle} •{' '}
              {activeInterview.difficulty}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">AI Mock Interview</h1>
          </div>
          <button
            type="button"
            onClick={() => setActiveInterview(null)}
            className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> New / Past Interviews
          </button>
        </div>

        {error && (
          <div className="tactile-card bg-pink/20 p-3.5 text-sm font-extrabold text-ink">{error}</div>
        )}

        {isCompleted ? (
          <div className="tactile-card-lg p-6 sm:p-8 text-ink space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-ink/15">
              <div>
                <span className="px-3 py-1 rounded-full bg-green border-2 border-ink text-xs font-extrabold">
                  Interview Complete
                </span>
                <h2 className="text-3xl font-extrabold mt-2">
                  Verdict: {activeInterview.verdict}
                </h2>
                <p className="text-sm text-muted font-bold mt-1">
                  Overall Readiness Score across {questions.length} questions
                </p>
              </div>
              <div className="tactile-card bg-yellow px-6 py-4 text-center shrink-0">
                <p className="text-xs font-extrabold uppercase text-ink/75">Score</p>
                <p className="text-4xl font-extrabold">{activeInterview.overallScore}%</p>
              </div>
            </div>

            <div className="space-y-4">
              {turns.map((turn) => (
                <div
                  key={turn.questionIndex}
                  className="rounded-2xl border-3 border-ink bg-sky/20 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-extrabold text-sm">
                      Q{turn.questionIndex + 1}: {turn.question}
                    </p>
                    <span className="px-2.5 py-0.5 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold shrink-0">
                      {turn.score}/10
                    </span>
                  </div>
                  <p className="text-xs bg-white rounded-xl border-2 border-ink p-3 font-bold text-ink/90">
                    Your answer: {turn.answerText}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="bg-green/20 rounded-xl border-2 border-ink p-2.5">
                      <p className="font-extrabold">Strengths</p>
                      <p className="text-ink/85 mt-0.5">{turn.strengths}</p>
                    </div>
                    <div className="bg-pink/15 rounded-xl border-2 border-ink p-2.5">
                      <p className="font-extrabold">To Improve</p>
                      <p className="text-ink/85 mt-0.5">{turn.improvements}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="tactile-card-lg p-6 sm:p-7 text-ink space-y-5">
            {/* Progress pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {questions.map((q, idx) => {
                  const answered = turns.some((t) => t.questionIndex === idx);
                  return (
                    <button
                      key={q.question}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`px-3 py-1 rounded-full border-2 border-ink text-xs font-extrabold cursor-pointer ${
                        idx === currentIdx
                          ? 'bg-yellow'
                          : answered
                          ? 'bg-green'
                          : 'bg-white'
                      }`}
                    >
                      Q{idx + 1}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-extrabold text-muted">
                {turns.length} of {questions.length} answered
              </span>
            </div>

            {currentQuestion && (
              <div className="space-y-4">
                <div className="rounded-2xl border-3 border-ink bg-sky/30 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-white border-2 border-ink text-[11px] font-extrabold">
                      {currentQuestion.focusArea || 'Core Competency'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleListenQuestion(currentQuestion.question)}
                      className="tactile-btn bg-yellow text-ink px-3 py-1 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {speaking ? 'Stop' : 'Listen'}
                    </button>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold leading-snug">
                    {currentQuestion.question}
                  </h2>
                </div>

                {currentTurn ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border-2 border-ink bg-green/20 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-green" />
                          Interviewer Feedback
                        </span>
                        <span className="px-3 py-0.5 rounded-full bg-yellow border-2 border-ink text-xs font-extrabold">
                          Score: {currentTurn.score}/10
                        </span>
                      </div>
                      <p className="text-xs font-bold">
                        <span className="font-extrabold">Strengths:</span> {currentTurn.strengths}
                      </p>
                      <p className="text-xs font-bold">
                        <span className="font-extrabold">To Improve:</span>{' '}
                        {currentTurn.improvements}
                      </p>
                      {currentTurn.sampleAnswer && (
                        <p className="text-xs bg-white rounded-xl border-2 border-ink p-2.5">
                          <span className="font-extrabold">Sample Strong Answer:</span>{' '}
                          {currentTurn.sampleAnswer}
                        </p>
                      )}
                    </div>

                    {currentIdx + 1 < questions.length && (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => i + 1)}
                        className="tactile-btn bg-yellow text-ink px-5 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        Next Question <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitAnswer} className="space-y-3">
                    <textarea
                      rows={5}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Speak or type your structured answer (clarify constraints, explain trade-offs, give an example)..."
                      className="tactile-input w-full p-4 text-sm font-bold"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleVoiceAnswer}
                        className={`tactile-btn px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                          micState === 'listening' ? 'bg-pink text-ink animate-pulse' : 'bg-pink/85 text-ink'
                        }`}
                      >
                        {micState === 'listening' ? (
                          <>
                            <Square className="w-3.5 h-3.5" /> Stop Recording
                          </>
                        ) : micState === 'processing' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcribing...
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" /> Voice Answer
                          </>
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={submitting || answerText.trim().length < 3}
                        className="tactile-btn bg-green text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Evaluating...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" /> Submit Answer
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Setup & History Screen
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="text-white space-y-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
          <Sparkles className="w-3.5 h-3.5" /> AI Interview Simulator
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold">Practice Real Interviews with AI</h1>
        <p className="text-white/85 text-sm sm:text-base">
          Answer by voice or text, get instant rubric scores (/10), and build interview confidence.
        </p>
      </div>

      {error && (
        <div className="tactile-card bg-pink/20 p-3.5 text-sm font-extrabold text-ink">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleStart}
          className="lg:col-span-7 tactile-card-lg p-6 text-ink space-y-5"
        >
          <h2 className="text-xl font-extrabold">Configure Mock Interview</h2>

          <div className="space-y-2">
            <label className="block text-xs font-extrabold uppercase text-muted">
              Role or Skill Topic
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleTitle(r)}
                  className={`px-3 py-1.5 rounded-full border-2 border-ink text-xs font-extrabold cursor-pointer ${
                    roleTitle === r ? 'bg-yellow' : 'bg-sky/30 hover:bg-sky/60'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Or type any role (e.g. Full-Stack Engineer, Product Manager)..."
              className="tactile-input w-full px-4 py-3 text-sm font-bold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase text-muted">
                Difficulty Level
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {DIFFICULTIES.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`py-2 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      difficulty === lvl ? 'bg-green' : 'bg-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase text-muted">
                Questions
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[3, 5].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`py-2 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      questionCount === cnt ? 'bg-sky' : 'bg-white'
                    }`}
                  >
                    {cnt} Questions
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={starting}
            className="tactile-btn w-full bg-yellow text-ink py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {starting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Preparing Questions...
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-ink" /> Start AI Interview
              </>
            )}
          </button>
        </form>

        {/* Past Interviews */}
        <div className="lg:col-span-5 tactile-card p-6 text-ink space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-violet" />
            <h2 className="text-xl font-extrabold">Recent Interviews</h2>
          </div>

          {interviews.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-ink/25 bg-sky/20 p-6 text-center text-xs font-bold text-muted">
              No mock interviews yet. Start your first session on the left!
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {interviews.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveInterview(item);
                    setCurrentIdx(0);
                    setAnswerText('');
                  }}
                  className="w-full text-left rounded-2xl border-2 border-ink bg-sky/25 hover:bg-sky/45 p-3.5 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm truncate">{item.roleTitle}</p>
                    <p className="text-xs text-muted font-bold">
                      {item.difficulty} • {item.turns?.length || 0}/{item.questions?.length || 0} Qs
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full border-2 border-ink text-xs font-extrabold shrink-0 ${
                      item.status === 'completed' ? 'bg-green' : 'bg-yellow'
                    }`}
                  >
                    {item.status === 'completed' ? `${item.overallScore}%` : 'Resume'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
