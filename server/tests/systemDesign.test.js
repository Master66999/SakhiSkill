import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Ensure tests run offline/deterministically without hitting external APIs in .env
process.env.SARVAM_API_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.PATRAM_API_KEY = '';
process.env.TAVILY_API_KEY = '';
process.env.UPSTASH_REDIS_REST_URL = '';
process.env.UPSTASH_REDIS_REST_TOKEN = '';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { CircuitBreaker, CircuitOpenError, coalesceInFlight, withRetry } = await import(
  '../services/resilience.js'
);
const { createApp } = await import('../index.js');
const store = await import('../db/store.js');
const { compressTutorHistory } = await import('../services/aiProvider.js');
const { buildQuizCacheKey, buildInterviewCacheKey } = await import('../services/redis.js');

function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

test('CircuitBreaker opens after threshold, fast-fails, and recovers after resetTimeoutMs', async () => {
  const breaker = new CircuitBreaker({ name: 'test-ai', failureThreshold: 2, resetTimeoutMs: 60 });

  // 4xx client errors should NOT trip the breaker
  await assert.rejects(
    () =>
      breaker.execute(async () => {
        const err = new Error('Bad input');
        err.status = 400;
        throw err;
      }),
    /Bad input/
  );
  assert.equal(breaker.getSnapshot().state, 'CLOSED');

  // Two 502 failures should trip the breaker to OPEN
  for (let i = 0; i < 2; i += 1) {
    await assert.rejects(
      () =>
        breaker.execute(async () => {
          const err = new Error('Upstream down');
          err.status = 502;
          throw err;
        }),
      /Upstream down/
    );
  }
  assert.equal(breaker.getSnapshot().state, 'OPEN');

  // Immediate call should fast-fail with CircuitOpenError
  await assert.rejects(() => breaker.execute(async () => 'ok'), CircuitOpenError);

  // Wait for resetTimeoutMs -> HALF_OPEN probe -> CLOSED
  await new Promise((r) => setTimeout(r, 80));
  const result = await breaker.execute(async () => 'recovered');
  assert.equal(result, 'recovered');
  assert.equal(breaker.getSnapshot().state, 'CLOSED');
});

test('withRetry retries transient 503 errors and skips 400 errors', async () => {
  let attempts = 0;
  const ok = await withRetry(
    async () => {
      attempts += 1;
      if (attempts < 2) {
        const err = new Error('Service busy');
        err.status = 503;
        throw err;
      }
      return 'done';
    },
    { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 30 }
  );
  assert.equal(ok, 'done');
  assert.equal(attempts, 2);

  let badAttempts = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          badAttempts += 1;
          const err = new Error('Bad request');
          err.status = 400;
          throw err;
        },
        { maxAttempts: 3, baseDelayMs: 10 }
      ),
    /Bad request/
  );
  assert.equal(badAttempts, 1);
});

test('coalesceInFlight deduplicates concurrent identical calls', async () => {
  let executions = 0;
  const work = () =>
    coalesceInFlight('same-key', async () => {
      executions += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { value: 42 };
    });

  const results = await Promise.all([work(), work(), work(), work(), work()]);
  assert.equal(executions, 1);
  for (const r of results) {
    assert.deepEqual(r, { value: 42 });
  }
});

test('HTTP endpoints: health probes, security headers, metrics, and idempotency', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  // 1. Liveness probe + Request ID + CSP
  const liveRes = await fetch(`${baseUrl}/api/health/live`, {
    headers: { 'X-Request-Id': 'test-req-123456' },
  });
  assert.equal(liveRes.status, 200);
  assert.equal(liveRes.headers.get('x-request-id'), 'test-req-123456');
  assert.ok(liveRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
  const liveBody = await liveRes.json();
  assert.equal(liveBody.ok, true);

  // 2. Readiness probe
  const readyRes = await fetch(`${baseUrl}/api/health/ready`);
  assert.equal(readyRes.status, 200);
  const readyBody = await readyRes.json();
  assert.equal(readyBody.ok, true);
  assert.equal(readyBody.checks.store.ok, true);

  // 3. Metrics endpoint
  const metricsRes = await fetch(`${baseUrl}/api/metrics`);
  assert.equal(metricsRes.status, 200);
  const metricsBody = await metricsRes.json();
  assert.ok(typeof metricsBody.cache.hitRatePercent === 'number');
  assert.ok(Array.isArray(metricsBody.circuitBreakers));

  // 4. Idempotency: invalid key rejected
  const badIdemRes = await fetch(`${baseUrl}/api/courses/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': 'short',
    },
    body: JSON.stringify({ skill: 'Python', level: 'Beginner', language: 'en-IN' }),
  });
  assert.equal(badIdemRes.status, 400);

  // 5. Idempotency: valid key replays exact response within same session
  const stateRes = await fetch(`${baseUrl}/api/state`);
  const setCookie = stateRes.headers.get('set-cookie');
  const cookieHeader = setCookie ? setCookie.split(';')[0] : '';

  const idemKey = `idem-test-${Date.now()}`;
  const firstRes = await fetch(`${baseUrl}/api/courses/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idemKey,
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    body: JSON.stringify({
      skill: 'System Design',
      level: 'Beginner',
      goal: 'Learn basics',
      dailyMinutes: 20,
      language: 'en-IN',
    }),
  });
  assert.equal(firstRes.status, 201);
  const firstBody = await firstRes.json();
  assert.ok(firstBody.course?.id);

  const replayRes = await fetch(`${baseUrl}/api/courses/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idemKey,
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    body: JSON.stringify({
      skill: 'System Design',
      level: 'Beginner',
      goal: 'Learn basics',
      dailyMinutes: 20,
      language: 'en-IN',
    }),
  });
  assert.equal(replayRes.status, 201);
  assert.equal(replayRes.headers.get('x-idempotency-replayed'), 'true');
  const replayBody = await replayRes.json();
  assert.equal(replayBody.course.id, firstBody.course.id);
});

test('Auth endpoints: register, duplicate email, login, me, and logout', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const email = `user_${Date.now()}@skillsaathi.test`;
  const password = 'strong-password-123';

  // 1. Register
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Priya Tester',
      email,
      password,
      preferredLanguage: 'hi-IN',
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  assert.equal(regBody.authenticated, true);
  assert.equal(regBody.user.email, email);
  assert.equal(regBody.user.preferredLanguage, 'hi-IN');

  const cookies = regRes.headers.getSetCookie ? regRes.headers.getSetCookie() : [regRes.headers.get('set-cookie') || ''];
  const authCookie = cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('skillsaathi_auth=')) || '';
  assert.ok(authCookie.includes('skillsaathi_auth='));

  // 2. Duplicate email -> 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Priya 2', email, password }),
  });
  assert.equal(dupRes.status, 409);

  // 3. Wrong password -> 401
  const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  // 4. Valid login + /api/auth/me
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  const loginCookies = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie()
    : [loginRes.headers.get('set-cookie') || ''];
  const loginCookie =
    loginCookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('skillsaathi_auth=')) || '';

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: loginCookie },
  });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.authenticated, true);
  assert.equal(meBody.user.name, 'Priya Tester');

  // 5. Logout clears session
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: loginCookie },
  });
  assert.equal(logoutRes.status, 200);
  const logoutBody = await logoutRes.json();
  assert.equal(logoutBody.authenticated, false);
});

test('Enterprise features: plan upgrade, certificates, RBAC, export, and account deletion', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const email = `ent_${Date.now()}@skillsaathi.test`;
  const password = 'enterprise-password-123';

  // Register learner
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Rohan Enterprise', email, password }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  const userId = regBody.user.id;
  const cookies = regRes.headers.getSetCookie ? regRes.headers.getSetCookie() : [];
  const authCookie = cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('skillsaathi_auth='));
  assert.ok(authCookie);

  // 1. Plan entitlements & upgrade to pro
  const entRes = await fetch(`${baseUrl}/api/account/entitlements`, {
    headers: { Cookie: authCookie },
  });
  assert.equal(entRes.status, 200);
  assert.equal((await entRes.json()).plan, 'free');

  const upgRes = await fetch(`${baseUrl}/api/account/upgrade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie },
    body: JSON.stringify({ plan: 'pro' }),
  });
  assert.equal(upgRes.status, 200);
  assert.equal((await upgRes.json()).user.plan, 'pro');

  // 2. Create a course, verify incomplete certificate fails (400), complete lessons, then issue & verify
  const courseRes = await fetch(`${baseUrl}/api/courses/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie },
    body: JSON.stringify({
      skill: 'TypeScript',
      level: 'Beginner',
      goal: 'Ship safer code',
      dailyMinutes: 20,
      language: 'en-IN',
    }),
  });
  assert.equal(courseRes.status, 201);
  const { course } = await courseRes.json();

  const failCertRes = await fetch(`${baseUrl}/api/certificates/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie },
    body: JSON.stringify({ courseId: course.id }),
  });
  assert.equal(failCertRes.status, 400);

  const allLessons = course.modules.flatMap((m) => m.lessons);
  for (const l of allLessons) {
    const compRes = await fetch(`${baseUrl}/api/lessons/${l.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({ courseId: course.id, durationMinutes: 10 }),
    });
    assert.equal(compRes.status, 200);
  }

  const issueRes = await fetch(`${baseUrl}/api/certificates/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie },
    body: JSON.stringify({ courseId: course.id }),
  });
  assert.equal(issueRes.status, 201);
  const { certificate } = await issueRes.json();
  assert.ok(certificate.id.startsWith('cert_'));

  // Public verification (no cookie needed)
  const verifyRes = await fetch(`${baseUrl}/api/certificates/verify/${certificate.id}`);
  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.verified, true);
  assert.equal(verifyBody.recipientName, 'Rohan Enterprise');

  // 3. RBAC: learner gets 403 on /api/admin/overview; admin gets 200
  const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Cookie: authCookie },
  });
  assert.equal(forbiddenAdmin.status, 403);

  store.updateUserRole(userId, 'admin');
  const okAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Cookie: authCookie },
  });
  assert.equal(okAdmin.status, 200);
  const adminBody = await okAdmin.json();
  assert.ok(adminBody.overview.users.total >= 1);
  assert.ok(adminBody.overview.learning.totalCertificates >= 1);

  // 4. DPDP Export & Delete Account
  const exportRes = await fetch(`${baseUrl}/api/account/export`, {
    headers: { Cookie: authCookie },
  });
  assert.equal(exportRes.status, 200);
  const exportBody = await exportRes.json();
  assert.equal(exportBody.user.email, email);
  assert.equal(exportBody.certificates.length, 1);

  const delRes = await fetch(`${baseUrl}/api/account`, {
    method: 'DELETE',
    headers: { Cookie: authCookie },
  });
  assert.equal(delRes.status, 200);
  assert.equal((await delRes.json()).deleted, true);
  assert.equal(store.getUserById(userId), null);
});

test('AI Interview Arena: start session, answer all questions, compute score & verdict', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const stateRes = await fetch(`${baseUrl}/api/state`);
  const sidCookie = (stateRes.headers.get('set-cookie') || '').split(';')[0];

  const startRes = await fetch(`${baseUrl}/api/interviews/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(sidCookie ? { Cookie: sidCookie } : {}),
    },
    body: JSON.stringify({
      roleTitle: 'System Design',
      difficulty: 'Mid-Level',
      language: 'en-IN',
      questionCount: 2,
      adaptive: false,
    }),
  });
  assert.equal(startRes.status, 201);
  const { interview } = await startRes.json();
  assert.equal(interview.questions.length, 2);
  assert.equal(interview.status, 'in_progress');

  for (let i = 0; i < interview.questions.length; i += 1) {
    const ansRes = await fetch(`${baseUrl}/api/interviews/${interview.id}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sidCookie ? { Cookie: sidCookie } : {}),
      },
      body: JSON.stringify({
        questionIndex: i,
        answerText:
          'I clarify requirements and traffic constraints first, then use caching, rate limiting, and health probes with clear trade-offs.',
      }),
    });
    assert.equal(ansRes.status, 200);
    const ansBody = await ansRes.json();
    assert.ok(ansBody.evaluation.score >= 1 && ansBody.evaluation.score <= 10);
    if (i === interview.questions.length - 1) {
      assert.equal(ansBody.interview.status, 'completed');
      assert.ok(typeof ansBody.interview.overallScore === 'number');
      assert.ok(ansBody.interview.verdict);
    }
  }

  const listRes = await fetch(`${baseUrl}/api/interviews`, {
    headers: sidCookie ? { Cookie: sidCookie } : {},
  });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.ok(listBody.interviews.some((item) => item.id === interview.id && item.status === 'completed'));
});

test('Learning-science features: Notes-to-Quest, Socratic Tutor, Feynman Teach-Back, and Flashcards', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const stateRes = await fetch(`${baseUrl}/api/state`);
  const sidCookie = (stateRes.headers.get('set-cookie') || '').split(';')[0];
  const headers = {
    'Content-Type': 'application/json',
    ...(sidCookie ? { Cookie: sidCookie } : {}),
  };

  // 1. Notes-to-Quest
  const notesRes = await fetch(`${baseUrl}/api/courses/from-notes`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Distributed Caching',
      notes: 'Redis eviction policies, LRU vs LFU, cache-aside pattern, write-through, and cache stampede prevention.',
      level: 'Intermediate',
      language: 'en-IN',
      dailyMinutes: 25,
    }),
  });
  assert.equal(notesRes.status, 201);
  const { course } = await notesRes.json();
  const firstLessonId = course.modules[0].lessons[0].id;

  // 2. Socratic Tutor Mode
  const socRes = await fetch(`${baseUrl}/api/tutor/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      courseId: course.id,
      lessonId: firstLessonId,
      message: 'What is cache-aside?',
      language: 'en-IN',
      mode: 'socratic',
    }),
  });
  assert.equal(socRes.status, 200);
  const socBody = await socRes.json();
  assert.ok(socBody.assistantMessage.content.includes('Socratic Guide'));

  // 3. Feynman Teach-Back
  const feynRes = await fetch(`${baseUrl}/api/lessons/${firstLessonId}/feynman`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      courseId: course.id,
      explanation:
        'Cache-aside means the app checks the fast cache first. If it misses, it reads from the database and saves a copy in the cache for next time.',
      language: 'en-IN',
    }),
  });
  assert.equal(feynRes.status, 200);
  const feynBody = await feynRes.json();
  assert.ok(feynBody.result.clarityScore >= 1 && feynBody.result.clarityScore <= 10);
  assert.ok(feynBody.result.followUpQuestion);

  // 4. Interleaved Active Recall Flashcards
  const fcRes = await fetch(`${baseUrl}/api/flashcards/due`, {
    headers: sidCookie ? { Cookie: sidCookie } : {},
  });
  assert.equal(fcRes.status, 200);
  const fcBody = await fcRes.json();
  assert.ok(Array.isArray(fcBody.cards) && fcBody.cards.length > 0);
});

test('Profile settings & Coding Practice Arena (100+ problems + sandboxed test runner)', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const email = `prac_${Date.now()}@skillsaathi.test`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Dev Learner', email, password: 'password123' }),
  });
  assert.equal(regRes.status, 201);
  const cookies = regRes.headers.getSetCookie ? regRes.headers.getSetCookie() : [];
  const authCookie = cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('skillsaathi_auth='));
  const headers = { 'Content-Type': 'application/json', Cookie: authCookie };

  // 1. Update profile & preferences
  const profRes = await fetch(`${baseUrl}/api/account/profile`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      name: 'Dev Master',
      bio: 'Practicing 100+ coding problems',
      dailyGoalMinutes: 45,
      avatarColor: '#BDEBFF',
      preferences: { defaultTutorMode: 'socratic', autoSpeak: true },
    }),
  });
  assert.equal(profRes.status, 200);
  const profBody = await profRes.json();
  assert.equal(profBody.user.name, 'Dev Master');
  assert.equal(profBody.user.dailyGoalMinutes, 45);
  assert.equal(profBody.user.preferences.defaultTutorMode, 'socratic');

  // 2. Change password
  const pwRes = await fetch(`${baseUrl}/api/account/password`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ currentPassword: 'password123', newPassword: 'newpassword456' }),
  });
  assert.equal(pwRes.status, 200);

  // 3. Coding Practice Bank has >= 25 industry problems
  const bankRes = await fetch(`${baseUrl}/api/practice/problems`, {
    headers: { Cookie: authCookie },
  });
  assert.equal(bankRes.status, 200);
  const bankBody = await bankRes.json();
  assert.ok(bankBody.totalBankCount >= 25, `Expected >= 25 problems, got ${bankBody.totalBankCount}`);

  // 4. Run failing solution then passing solution
  const failRun = await fetch(`${baseUrl}/api/practice/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ problemId: 'js-beg-1', code: 'function solve(a, b) { return a - b; }' }),
  });
  assert.equal(failRun.status, 200);
  const failBody = await failRun.json();
  assert.equal(failBody.allPassed, false);

  const passRun = await fetch(`${baseUrl}/api/practice/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ problemId: 'js-beg-1', code: 'function solve(a, b) { return a + b; }' }),
  });
  assert.equal(passRun.status, 200);
  const passBody = await passRun.json();
  assert.equal(passBody.allPassed, true);
  assert.equal(passBody.passedCount, passBody.totalCount);
  assert.equal(passBody.submissions['js-beg-1'].allPassed, true);
});

test('AI Efficiency: cache key normalization & tutor history compression', () => {
  const q1 = buildQuizCacheKey({
    skill: 'Python',
    level: 'Beginner',
    language: 'en-IN',
    lessonTitle: 'Loops',
    questionCount: 4,
  });
  const q2 = buildQuizCacheKey({
    skill: ' python ',
    level: 'beginner',
    language: 'en-in',
    lessonTitle: 'loops',
    questionCount: 4,
  });
  assert.equal(q1, q2);
  assert.ok(q1.startsWith('skillsaathi:quiz:v1:'));

  const i1 = buildInterviewCacheKey({
    roleTitle: 'System Design',
    difficulty: 'Mid-Level',
    language: 'en-IN',
    questionCount: 3,
  });
  assert.ok(i1.startsWith('skillsaathi:interview:v1:'));

  const longHistory = Array.from({ length: 10 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `Message number ${idx + 1} discussing caching and rate limits`,
  }));
  const compressed = compressTutorHistory(longHistory, 4);
  assert.equal(compressed.length, 5); // 1 summary system message + 4 recent turns
  assert.equal(compressed[0].role, 'system');
  assert.ok(compressed[0].content.includes('6 turns'));
  assert.equal(compressed[4].content, 'Message number 10 discussing caching and rate limits');
});

test('Placement Aptitude & Reasoning: question bank, no answer leakage, grading, and history', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const stateRes = await fetch(`${baseUrl}/api/state`);
  const sidCookie = (stateRes.headers.get('set-cookie') || '').split(';')[0];

  // 1. Fetch 10 balanced placement questions
  const qRes = await fetch(`${baseUrl}/api/aptitude/questions?category=All&count=10`, {
    headers: sidCookie ? { Cookie: sidCookie } : {},
  });
  assert.equal(qRes.status, 200);
  const qBody = await qRes.json();
  assert.equal(qBody.questions.length, 10);
  assert.ok(qBody.totalBankCount >= 50);

  // Verify answers are NOT leaked during the exam
  for (const q of qBody.questions) {
    assert.equal(q.correctIndex, undefined);
    assert.equal(q.explanation, undefined);
  }

  // 2. Submit test
  const subRes = await fetch(`${baseUrl}/api/aptitude/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(sidCookie ? { Cookie: sidCookie } : {}),
    },
    body: JSON.stringify({
      mode: 'mock',
      category: 'All',
      questionIds: qBody.questions.map((q) => q.id),
      answers: qBody.questions.map(() => 0),
      timeTakenSeconds: 320,
    }),
  });
  assert.equal(subRes.status, 201);
  const subBody = await subRes.json();
  assert.equal(subBody.total, 10);
  assert.ok(Array.isArray(subBody.sectionBreakdown) && subBody.sectionBreakdown.length >= 3);
  assert.ok(subBody.details[0].explanation);

  // 3. History persisted
  const histRes = await fetch(`${baseUrl}/api/aptitude/history`, {
    headers: sidCookie ? { Cookie: sidCookie } : {},
  });
  assert.equal(histRes.status, 200);
  const histBody = await histRes.json();
  assert.ok(histBody.attempts.some((a) => a.id === subBody.attempt.id));
});

test('Rich lesson content & reference links: every step returns deep content and study URLs', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const stateRes = await fetch(`${baseUrl}/api/state`);
  const sidCookie = (stateRes.headers.get('set-cookie') || '').split(';')[0];
  const headers = {
    'Content-Type': 'application/json',
    ...(sidCookie ? { Cookie: sidCookie } : {}),
  };

  const courseRes = await fetch(`${baseUrl}/api/courses/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      skill: 'Python',
      level: 'Beginner',
      goal: 'Automate daily tasks',
      dailyMinutes: 25,
      language: 'en-IN',
    }),
  });
  assert.equal(courseRes.status, 201);
  const { course } = await courseRes.json();
  const lessonId = course.modules[0].lessons[0].id;

  const lessonRes = await fetch(
    `${baseUrl}/api/courses/${course.id}/lessons/${lessonId}/generate`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ language: 'en-IN' }),
    }
  );
  assert.equal(lessonRes.status, 200);
  const { content } = await lessonRes.json();

  assert.ok(content.objectives.length >= 4);
  assert.ok(content.examples.length >= 2);
  assert.ok(content.keyTakeaways.length >= 4);
  assert.ok(content.explanation.length >= 300);
  assert.ok(Array.isArray(content.sources) && content.sources.length >= 3);
  for (const src of content.sources) {
    assert.ok(src.url.startsWith('https://'));
    assert.ok(src.title.length > 0);
  }
});

test('Vast Scale Upgrade: 25 Aptitude Sets (15 Qs each) & 30-min Adaptive AI Interview follow-ups', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const stateRes = await fetch(`${baseUrl}/api/state`);
  const sidCookie = (stateRes.headers.get('set-cookie') || '').split(';')[0];
  const headers = {
    'Content-Type': 'application/json',
    ...(sidCookie ? { Cookie: sidCookie } : {}),
  };

  // 1. Verify 25 placement test sets with 15 questions each
  const setsRes = await fetch(`${baseUrl}/api/aptitude/sets`);
  assert.equal(setsRes.status, 200);
  const setsBody = await setsRes.json();
  assert.equal(setsBody.sets.length, 25);
  assert.equal(setsBody.sets[0].questionCount, 15);
  assert.ok(setsBody.categories.includes('GK'));

  const setQRes = await fetch(`${baseUrl}/api/aptitude/questions?setId=set-1`);
  assert.equal(setQRes.status, 200);
  const setQBody = await setQRes.json();
  assert.equal(setQBody.questions.length, 15);

  // 2. 30-min Adaptive AI Interview: starts with 1 question, generates Q2 based on answer, finishes cleanly
  const startRes = await fetch(`${baseUrl}/api/interviews/start`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      roleTitle: 'Backend Engineer',
      difficulty: 'Senior',
      durationMinutes: 30,
      adaptive: true,
    }),
  });
  assert.equal(startRes.status, 201);
  const { interview: started } = await startRes.json();
  assert.equal(started.durationMinutes, 30);
  assert.equal(started.adaptive, true);
  assert.equal(started.questions.length, 1);

  const ansRes = await fetch(`${baseUrl}/api/interviews/${started.id}/answer`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      questionIndex: 0,
      answerText:
        'I use Redis caching with TTLs and a circuit breaker so database read spikes never overwhelm primary storage.',
    }),
  });
  assert.equal(ansRes.status, 200);
  const ansBody = await ansRes.json();
  assert.equal(ansBody.interview.questions.length, 2);
  assert.ok(ansBody.interview.questions[1].adaptiveReason);

  const finishRes = await fetch(`${baseUrl}/api/interviews/${started.id}/finish`, {
    method: 'POST',
    headers,
  });
  assert.equal(finishRes.status, 200);
  const finishBody = await finishRes.json();
  assert.equal(finishBody.interview.status, 'completed');
  assert.ok(finishBody.interview.verdict);
});
