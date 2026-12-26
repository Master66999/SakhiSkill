async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.isDemo = Boolean(data.isDemo);
    throw err;
  }
  return data;
}

export const api = {
  getState: () => request('/state'),
  getHealth: () => request('/health'),

  generateCourse: (payload) =>
    request('/courses/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteCourse: (courseId) =>
    request(`/courses/${courseId}`, { method: 'DELETE' }),

  generateLesson: (courseId, lessonId, payload = {}) =>
    request(`/courses/${courseId}/lessons/${lessonId}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  completeLesson: (lessonId, payload) =>
    request(`/lessons/${lessonId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  checkExercise: (lessonId, payload) =>
    request(`/lessons/${lessonId}/exercise/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  sendTutorMessage: (payload) =>
    request('/tutor/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateQuiz: (payload) =>
    request('/quiz/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitQuiz: (payload) =>
    request('/quiz/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  transcribeAudio: (audioBlob, languageCode = 'unknown', mode = 'transcribe') => {
    const form = new FormData();
    form.append('audio', audioBlob, 'voice-question.webm');
    form.append('languageCode', languageCode);
    form.append('mode', mode);
    return request('/voice/stt', {
      method: 'POST',
      body: form,
    });
  },

  synthesizeSpeech: (payload) =>
    request('/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitLessonFeedback: (lessonId, payload) =>
    request(`/lessons/${lessonId}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  reviewLesson: (lessonId, payload) =>
    request(`/lessons/${lessonId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  snapAndLearn: (imageFile, { courseId, lessonId = null, question = '', language = 'en-IN' }) => {
    const form = new FormData();
    form.append('image', imageFile);
    form.append('courseId', courseId);
    if (lessonId) form.append('lessonId', lessonId);
    form.append('question', question);
    form.append('language', language);
    return request('/tutor/snap', {
      method: 'POST',
      body: form,
    });
  },

  streamTutorMessage: async (payload, { onUser, onToken, onDone } = {}) => {
    const res = await fetch('/api/tutor/stream', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Stream failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        const parsed = JSON.parse(dataStr);
        if (eventName === 'user') onUser?.(parsed);
        else if (eventName === 'token') onToken?.(parsed.delta || '');
        else if (eventName === 'done') onDone?.(parsed);
        else if (eventName === 'error') throw new Error(parsed.error || 'Stream error');
      }
    }
  },
};

export function createAudioFromBase64(base64, mimeType = 'audio/wav') {
  const byteChars = atob(base64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
  return { audio, url };
}
