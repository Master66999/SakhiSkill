import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Send, Volume2, VolumeX, Loader2, Camera } from 'lucide-react';
import { api, createAudioFromBase64 } from '../api/client.js';

const QUICK_PROMPTS = [
  'Explain this with 3 real-world examples',
  'Debug my understanding step-by-step',
  'Give me a mini practice challenge',
  'Summarize key takeaways in 4 bullets',
];

const TUTOR_MODES = [
  { id: 'standard', label: 'Standard' },
  { id: 'socratic', label: 'Socratic' },
  { id: 'debugger', label: 'Debugger' },
  { id: 'analogy', label: 'Analogy' },
];

export default function TutorView({
  course,
  activeLessonId,
  messages,
  language,
  sarvamConfigured,
  onNewMessages,
  onCreateCourse,
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [micState, setMicState] = useState('idle'); // idle | listening | processing | speaking
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [tutorMode, setTutorMode] = useState('standard');
  const [playingId, setPlayingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [uploadingSnap, setUploadingSnap] = useState(false);
  const snapInputRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioRef = useRef(null);
  const endRef = useRef(null);

  const currentLesson = course
    ? course.modules.flatMap((m) => m.lessons).find((l) => l.id === activeLessonId)
    : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      if (audioRef.current) audioRef.current.pause();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function speakText(text, msgId) {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    if (playingId === msgId) {
      setPlayingId(null);
      setMicState('idle');
      return;
    }

    if (!sarvamConfigured) {
      setNotice('Bulbul voice playback is disabled in Demo Mode. Add SARVAM_API_KEY in .env.');
      return;
    }

    try {
      setPlayingId(msgId);
      setMicState('speaking');
      setNotice('');
      const res = await api.synthesizeSpeech({ text, languageCode: language });
      const { audio } = createAudioFromBase64(res.audioBase64, res.mimeType);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingId(null);
        setMicState('idle');
      };
      await audio.play();
    } catch (err) {
      setPlayingId(null);
      setMicState('idle');
      setNotice(err.message);
    }
  }

  async function handleSend(textToSend) {
    const clean = (textToSend ?? input).trim();
    if (!clean || !course || sending) return;

    setInput('');
    setNotice('');
    setSending(true);
    setStreamingText('');
    try {
      let finalAssistant = null;
      await api.streamTutorMessage(
        {
          courseId: course.id,
          lessonId: currentLesson?.id || null,
          message: clean,
          language,
          mode: tutorMode,
        },
        {
          onToken: (delta) => setStreamingText((prev) => prev + delta),
          onDone: ({ userMessage, assistantMessage }) => {
            finalAssistant = assistantMessage;
            setStreamingText('');
            onNewMessages(course.id, [userMessage, assistantMessage]);
          },
        }
      );
      if (autoSpeak && sarvamConfigured && finalAssistant) {
        speakText(finalAssistant.content, finalAssistant.id);
      }
    } catch (err) {
      setStreamingText('');
      setNotice(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleSnapUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !course || uploadingSnap) return;

    setUploadingSnap(true);
    setNotice('');
    try {
      const res = await api.snapAndLearn(file, {
        courseId: course.id,
        lessonId: currentLesson?.id || null,
        question: input.trim() || 'Explain what is in this image and give me helpful feedback.',
        language,
      });
      setInput('');
      onNewMessages(course.id, [res.userMessage, res.assistantMessage]);
    } catch (err) {
      setNotice(err.message);
    } finally {
      setUploadingSnap(false);
    }
  }

  async function handleMicToggle() {
    if (!sarvamConfigured) {
      setNotice('Saaras Speech-to-Text is disabled in Demo Mode. Add SARVAM_API_KEY in .env, or type your question.');
      return;
    }

    if (micState === 'speaking') {
      audioRef.current?.pause();
      setPlayingId(null);
      setMicState('idle');
      return;
    }

    if (micState === 'listening') {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (micState === 'processing') return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      setNotice('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordSeconds(0);
        if (blob.size < 400) {
          setMicState('idle');
          return;
        }
        setMicState('processing');
        try {
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (stt.transcript) {
            setMicState('idle');
            await handleSend(stt.transcript);
          } else {
            setMicState('idle');
            setNotice('Could not detect speech. Try speaking closer to the mic.');
          }
        } catch (err) {
          setMicState('idle');
          setNotice(err.message);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('listening');
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 29) {
            recorder.stop();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMicState('idle');
      setNotice('Microphone access denied. Allow mic permission or type below.');
    }
  }

  if (!course) {
    return (
      <div className="tactile-card-lg bg-surface p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-3xl font-extrabold text-ink">Pick a quest first</h1>
        <p className="text-sm font-medium text-muted">
          Your voice tutor adapts to your active quest and lesson.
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

  const micLabel =
    micState === 'listening'
      ? `Listening (${recordSeconds}s / 30s) — tap to stop`
      : micState === 'processing'
        ? 'Transcribing with Saaras...'
        : micState === 'speaking'
          ? 'Speaking reply — tap to stop'
          : sarvamConfigured
            ? 'Tap mic and ask in your language'
            : 'Voice mic disabled in Demo Mode';

  return (
    <div className="space-y-5 pb-10">
      {/* Header + Central Voice Control */}
      <div className="tactile-card-lg bg-surface p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-5">
        <div className="text-center md:text-left space-y-1.5">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="inline-block bg-sky text-ink border-3 border-ink rounded-full px-3 py-0.5 text-xs font-extrabold">
              {course.skill} • {course.level}
            </span>
            <div className="inline-flex flex-wrap gap-1 bg-sky/25 p-1 rounded-full border-2 border-ink">
              {TUTOR_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTutorMode(m.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold cursor-pointer transition-colors ${
                    tutorMode === m.id ? 'bg-yellow text-ink border border-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {currentLesson ? currentLesson.title : 'Voice AI Tutor'}
          </h1>
          <p className="text-xs font-semibold text-muted">{micLabel}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="p-2.5 rounded-full bg-pink/25 inline-flex">
            <button
              type="button"
              onClick={handleMicToggle}
              aria-label={micLabel}
              className={`tactile-circle w-20 h-20 bg-pink text-ink flex items-center justify-center cursor-pointer ${
                micState === 'listening' ? 'mic-listening' : ''
              }`}
            >
              {micState === 'processing' ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : micState === 'listening' || micState === 'speaking' ? (
                <Square className="w-7 h-7 fill-ink" />
              ) : (
                <Mic className="w-8 h-8 stroke-[2.5]" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`tactile-btn px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              autoSpeak ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            Auto-speak {autoSpeak ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Chat Transcript Card */}
      <div className="tactile-card-lg bg-surface flex flex-col h-[520px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {messages.length === 0 && (
            <div className="text-center max-w-lg mx-auto py-6 space-y-4">
              <h2 className="text-xl font-extrabold text-ink">
                Ask anything — by voice or text
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSend(p)}
                    className="tactile-btn bg-[#F6F7FC] text-ink p-3 text-xs font-bold text-left cursor-pointer"
                  >
                    “{p}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl border-3 border-ink px-4 py-3 text-sm font-medium leading-relaxed whitespace-pre-line shadow-[0_4px_0_#17123A] ${
                    isUser ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {msg.content}
                  {!isUser && (
                    <div className="mt-2 pt-2 border-t border-ink/15 flex items-center justify-between gap-4">
                      <span className="text-[11px] font-bold text-muted">
                        {msg.isDemo ? 'Demo response' : 'Sarvam Tutor'}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(msg.content, msg.id)}
                        className="tactile-btn inline-flex items-center gap-1 text-xs font-extrabold text-ink bg-yellow px-3 py-1 cursor-pointer"
                      >
                        {playingId === msg.id ? (
                          <>
                            <Square className="w-3 h-3 fill-ink" /> Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" /> Play
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && streamingText && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl border-3 border-ink px-4 py-3 text-sm font-medium leading-relaxed whitespace-pre-line shadow-[0_4px_0_#17123A] bg-[#F6F7FC] text-ink">
                {streamingText}
                <span className="inline-block w-2 h-4 bg-violet ml-1 animate-pulse align-middle" />
              </div>
            </div>
          )}

          {sending && !streamingText && (
            <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-ink bg-yellow/30 px-4 py-2.5 text-xs font-extrabold text-ink">
              <Loader2 className="w-4 h-4 animate-spin" />
              Thinking...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="p-4 border-t-3 border-ink bg-[#F6F7FC] space-y-2">
          {notice && (
            <div className="rounded-xl bg-yellow/40 border-2 border-ink px-3 py-2 text-xs font-bold text-ink">
              {notice}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2.5"
          >
            <input
              ref={snapInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleSnapUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => snapInputRef.current?.click()}
              disabled={uploadingSnap || sending}
              title="Snap & Learn: upload a photo of notes, code, or a diagram"
              className="tactile-btn bg-sky text-ink px-3.5 py-3 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {uploadingSnap ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span className="hidden sm:inline">Snap</span>
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a follow-up question..."
              className="focus-ink tactile-input flex-1 px-4 py-3 text-sm font-bold text-ink"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="tactile-btn bg-yellow text-ink px-5 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
