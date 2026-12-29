import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Video,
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
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [secondsLeft, setSecondsLeft] = useState(30 * 60);
  const [answerText, setAnswerText] = useState('');
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [micState, setMicState] = useState('idle'); // idle | listening | processing
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');

  // Video & Mic Green Room state
  const [mediaStatus, setMediaStatus] = useState({ video: 'idle', audio: 'idle' }); // idle | ready | denied
  const [camEnabled, setCamEnabled] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const liveStreamRef = useRef(null);
  const videoElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const levelRafRef = useRef(null);
  const interviewTimerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const audioRef = useRef(null);

  function stopMediaStream() {
    cancelAnimationFrame(levelRafRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    setAudioLevel(0);
  }

  function attachVideoElement(el) {
    videoElRef.current = el;
    if (el && liveStreamRef.current) {
      el.srcObject = liveStreamRef.current;
    }
  }

  async function requestMediaAccess() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaStatus({ video: 'denied', audio: 'denied' });
      return null;
    }
    if (liveStreamRef.current) {
      return liveStreamRef.current;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      liveStreamRef.current = stream;
      setMediaStatus({
        video: stream.getVideoTracks().length > 0 ? 'ready' : 'denied',
        audio: stream.getAudioTracks().length > 0 ? 'ready' : 'denied',
      });
      setCamEnabled(true);
      setMicMuted(false);
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
      }
      startAudioMeter(stream);
      return stream;
    } catch {
      // Fallback: try audio-only if camera is unavailable or denied
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
        liveStreamRef.current = audioOnly;
        setMediaStatus({ video: 'denied', audio: 'ready' });
        setCamEnabled(false);
        setMicMuted(false);
        startAudioMeter(audioOnly);
        return audioOnly;
      } catch {
        setMediaStatus({ video: 'denied', audio: 'denied' });
        return null;
      }
    }
  }

  function startAudioMeter(stream) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || stream.getAudioTracks().length === 0) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((s, v) => s + v, 0) / data.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        levelRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Ignore Web Audio errors
    }
  }

  function toggleCamera() {
    if (!liveStreamRef.current) return;
    const next = !camEnabled;
    liveStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  }

  function toggleMicMute() {
    if (!liveStreamRef.current) return;
    const next = !micMuted;
    liveStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  }

  useEffect(() => {
    api
      .getInterviews()
      .then((res) => setInterviews(res.interviews || []))
      .catch(() => {});
    return () => {
      clearInterval(interviewTimerRef.current);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      audioRef.current?.pause();
      stopMediaStream();
    };
  }, []);

  function startInterviewCountdown(mins) {
    clearInterval(interviewTimerRef.current);
    setSecondsLeft(mins * 60);
    interviewTimerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interviewTimerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleFinishEarly() {
    if (!activeInterview) return;
    clearInterval(interviewTimerRef.current);
    try {
      const res = await api.finishInterview(activeInterview.id);
      setActiveInterview(res.interview);
      setInterviews((prev) =>
        prev.map((item) => (item.id === res.interview.id ? res.interview : item))
      );
      stopMediaStream();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStart(e) {
    e?.preventDefault();
    if (!roleTitle.trim()) return;
    setStarting(true);
    setError('');
    try {
      // Request video & mic access when starting interview
      await requestMediaAccess();

      const res = await api.startInterview({
        roleTitle: roleTitle.trim(),
        difficulty,
        language,
        durationMinutes,
        adaptive: true,
      });
      setActiveInterview(res.interview);
      setCurrentIdx(0);
      setAnswerText('');
      startInterviewCountdown(res.interview.durationMinutes || durationMinutes);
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
      if (res.interview.status === 'completed') {
        clearInterval(interviewTimerRef.current);
        stopMediaStream();
      }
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
      const stream = liveStreamRef.current || (await navigator.mediaDevices.getUserMedia({ audio: true }));
      const audioStream = new MediaStream(stream.getAudioTracks());
      const recorder = new MediaRecorder(audioStream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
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
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-white">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
              <Briefcase className="w-3.5 h-3.5" /> {activeInterview.roleTitle} •{' '}
              {activeInterview.difficulty}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">AI Mock Interview Room</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isCompleted && (
              <div className="px-3.5 py-2 rounded-xl border-2 border-ink bg-yellow text-ink font-mono text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </div>
            )}
            {!isCompleted && turns.length > 0 && (
              <button
                type="button"
                onClick={handleFinishEarly}
                className="tactile-btn bg-green text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Finish &amp; Get Verdict
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearInterval(interviewTimerRef.current);
                stopMediaStream();
                setActiveInterview(null);
              }}
              className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left/Main: Question & Answer */}
            <div className="lg:col-span-8 tactile-card-lg p-6 text-ink space-y-5">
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
                    {currentQuestion.adaptiveReason && (
                      <p className="text-[11px] font-extrabold text-violet">
                        Adaptive Follow-Up: {currentQuestion.adaptiveReason}
                      </p>
                    )}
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

            {/* Right Rail: Live Candidate Video & Mic Feed */}
            <div className="lg:col-span-4 tactile-card p-4 text-ink space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-muted inline-flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-violet" /> Candidate Camera
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border-2 border-ink text-[10px] font-extrabold ${
                    mediaStatus.video === 'ready' ? 'bg-green' : 'bg-sky/40'
                  }`}
                >
                  {mediaStatus.video === 'ready' ? 'LIVE' : 'AUDIO / TEXT'}
                </span>
              </div>

              <div className="relative rounded-2xl border-3 border-ink bg-ink aspect-video overflow-hidden flex items-center justify-center">
                {mediaStatus.video === 'ready' && camEnabled ? (
                  <video
                    ref={attachVideoElement}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                ) : (
                  <div className="text-center text-white/80 space-y-1 p-4">
                    <CameraOff className="w-7 h-7 mx-auto text-pink" />
                    <p className="text-xs font-bold">
                      {mediaStatus.video === 'denied'
                        ? 'Camera permission off — audio/text active'
                        : 'Camera paused'}
                    </p>
                  </div>
                )}
              </div>

              {/* Mic Level Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-muted">
                  <span>Mic Level</span>
                  <span>{micMuted ? 'Muted' : `${audioLevel}%`}</span>
                </div>
                <div className="w-full h-2 bg-sky/40 rounded-full border-2 border-ink overflow-hidden">
                  <div
                    className="h-full bg-green transition-all duration-75"
                    style={{ width: `${micMuted ? 0 : audioLevel}%` }}
                  />
                </div>
              </div>

              {/* Media Controls */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleCamera}
                  disabled={mediaStatus.video !== 'ready'}
                  className="tactile-btn bg-white text-ink py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {camEnabled ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
                  {camEnabled ? 'Cam On' : 'Cam Off'}
                </button>
                <button
                  type="button"
                  onClick={toggleMicMute}
                  disabled={mediaStatus.audio !== 'ready'}
                  className="tactile-btn bg-white text-ink py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {micMuted ? <MicOff className="w-3.5 h-3.5 text-pink" /> : <Mic className="w-3.5 h-3.5 text-green" />}
                  {micMuted ? 'Muted' : 'Mic On'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Setup & Green Room Screen
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="text-white space-y-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow text-ink border-2 border-ink text-xs font-extrabold">
          <Sparkles className="w-3.5 h-3.5" /> AI Interview Simulator
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold">Practice Real Interviews with AI</h1>
        <p className="text-white/85 text-sm sm:text-base">
          Test your camera &amp; mic in the Green Room, answer by voice or text, and get instant rubric scores.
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
                Session Duration (Adaptive Follow-Ups)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[10, 20, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`py-2 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer ${
                      durationMinutes === mins ? 'bg-sky' : 'bg-white'
                    }`}
                  >
                    {mins} min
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
                <Loader2 className="w-5 h-5 animate-spin" /> Connecting Video/Mic &amp; Questions...
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-ink" /> Start AI Interview (Video &amp; Mic)
              </>
            )}
          </button>
        </form>

        {/* Right: Video & Mic Green Room + Past Interviews */}
        <div className="lg:col-span-5 space-y-5">
          <div className="tactile-card p-5 text-ink space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm inline-flex items-center gap-1.5">
                <Video className="w-4 h-4 text-violet" /> Video &amp; Mic Green Room
              </span>
              <button
                type="button"
                onClick={requestMediaAccess}
                className="tactile-btn bg-sky text-ink px-3 py-1 text-xs font-extrabold cursor-pointer"
              >
                Test Camera &amp; Mic
              </button>
            </div>

            <div className="rounded-2xl border-3 border-ink bg-ink aspect-video overflow-hidden flex items-center justify-center">
              {mediaStatus.video === 'ready' ? (
                <video
                  ref={attachVideoElement}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="text-center text-white/80 p-4 space-y-1">
                  <Camera className="w-7 h-7 mx-auto text-yellow" />
                  <p className="text-xs font-bold">
                    Click &ldquo;Test Camera &amp; Mic&rdquo; or start interview to grant access
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] font-extrabold">
              <span
                className={`px-2.5 py-0.5 rounded-full border-2 border-ink ${
                  mediaStatus.video === 'ready'
                    ? 'bg-green'
                    : mediaStatus.video === 'denied'
                    ? 'bg-pink/30'
                    : 'bg-white'
                }`}
              >
                Camera: {mediaStatus.video}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border-2 border-ink ${
                  mediaStatus.audio === 'ready'
                    ? 'bg-green'
                    : mediaStatus.audio === 'denied'
                    ? 'bg-pink/30'
                    : 'bg-white'
                }`}
              >
                Mic: {mediaStatus.audio} ({audioLevel}%)
              </span>
            </div>
          </div>

          <div className="tactile-card p-5 text-ink space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-violet" />
              <h2 className="text-lg font-extrabold">Recent Interviews</h2>
            </div>

            {interviews.length === 0 ? (
              <p className="text-xs font-bold text-muted">
                No mock interviews yet. Start your first session!
              </p>
            ) : (
              <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                {interviews.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveInterview(item);
                      setCurrentIdx(0);
                      setAnswerText('');
                    }}
                    className="w-full text-left rounded-2xl border-2 border-ink bg-sky/25 hover:bg-sky/45 p-3 flex items-center justify-between gap-3 cursor-pointer"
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
    </div>
  );
}
