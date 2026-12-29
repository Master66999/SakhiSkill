import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { api } from './api/client.js';
import { ensureScriptFont } from './utils/fonts.js';
import TopNav from './components/TopNav.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';
import LandingView from './components/LandingView.jsx';
import LoginView from './components/LoginView.jsx';
import DashboardView from './components/DashboardView.jsx';
import AccountModal from './components/AccountModal.jsx';
import AdminConsoleView from './components/AdminConsoleView.jsx';
import InterviewView from './components/InterviewView.jsx';
import PracticeView from './components/PracticeView.jsx';
import AptitudeView from './components/AptitudeView.jsx';
import FlashcardsModal from './components/FlashcardsModal.jsx';
import HomeView from './components/HomeView.jsx';
import CourseBuilderView from './components/CourseBuilderView.jsx';
import LessonStudioView from './components/LessonStudioView.jsx';
import TutorView from './components/TutorView.jsx';
import QuizArenaView from './components/QuizArenaView.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState('login');
  const [healthInfo, setHealthInfo] = useState({ languages: [] });
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | home | learn | tutor | quiz | builder
  const [activeCourseId, setActiveCourseId] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [language, setLanguage] = useState('en-IN');
  const [prefilledSkill, setPrefilledSkill] = useState('');
  const [isGeneratingCourse, setIsGeneratingCourse] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showFlashcardsModal, setShowFlashcardsModal] = useState(false);

  useEffect(() => {
    bootstrapSession();
  }, []);

  useEffect(() => {
    ensureScriptFont(language);
  }, [language]);

  async function bootstrapSession() {
    setLoading(true);
    try {
      const [authRes, healthRes] = await Promise.all([
        api.getAuthMe(),
        api.getHealth().catch(() => ({ languages: [] })),
      ]);
      setHealthInfo(healthRes || { languages: [] });
      if (authRes?.authenticated && authRes.user) {
        setUser(authRes.user);
        setLanguage(authRes.user.preferredLanguage || 'en-IN');
        await refreshState();
      } else {
        setUser(null);
        setLoading(false);
      }
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
      setLoading(false);
    } finally {
      setAuthChecked(true);
    }
  }

  async function handleAuthenticated(loggedInUser) {
    setUser(loggedInUser);
    setLanguage(loggedInUser?.preferredLanguage || 'en-IN');
    setActiveCourseId(null);
    setActiveLessonId(null);
    setActiveTab('dashboard');
    setLoading(true);
    await refreshState();
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
    setState(null);
    setActiveCourseId(null);
    setActiveLessonId(null);
    setActiveTab('dashboard');
  }

  async function refreshState() {
    try {
      const data = await api.getState();
      setState(data);
      if (data.courses.length > 0 && !activeCourseId) {
        const first = data.courses[0];
        setActiveCourseId(first.id);
        setLanguage(first.language || 'en-IN');
        const firstLesson = first.modules?.[0]?.lessons?.[0]?.id || null;
        setActiveLessonId(firstLesson);
      }
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleChangeLanguage(code) {
    setLanguage(code);
    ensureScriptFont(code);
  }

  function handleStartQuest(skillName) {
    setPrefilledSkill(skillName || '');
    setBuilderError('');
    setActiveTab('builder');
  }

  async function handleGenerateCourse(payload) {
    setIsGeneratingCourse(true);
    setBuilderError('');
    try {
      const res = payload?.notes
        ? await api.generateCourseFromNotes(payload)
        : await api.generateCourse(payload);
      await refreshState();
      setActiveCourseId(res.course.id);
      setLanguage(res.course.language);
      const firstLesson = res.course.modules?.[0]?.lessons?.[0]?.id || null;
      setActiveLessonId(firstLesson);
      setActiveTab('learn');
    } catch (err) {
      setBuilderError(err.message);
    } finally {
      setIsGeneratingCourse(false);
    }
  }

  async function handleDeleteCourse(courseId) {
    await api.deleteCourse(courseId);
    const updated = await api.getState();
    setState(updated);
    if (activeCourseId === courseId) {
      const next = updated.courses[0] || null;
      setActiveCourseId(next?.id || null);
      setActiveLessonId(next?.modules?.[0]?.lessons?.[0]?.id || null);
    }
  }

  function handleSelectCourse(courseId) {
    setActiveCourseId(courseId);
    const found = state?.courses.find((c) => c.id === courseId);
    if (found) {
      setLanguage(found.language || 'en-IN');
      setActiveLessonId(found.modules?.[0]?.lessons?.[0]?.id || null);
    }
  }

  function handleOpenCourse(courseId, lessonId) {
    setActiveCourseId(courseId);
    const found = state?.courses.find((c) => c.id === courseId);
    if (found) {
      setLanguage(found.language || 'en-IN');
      setActiveLessonId(lessonId || found.modules?.[0]?.lessons?.[0]?.id || null);
    }
    setActiveTab('learn');
  }

  function handleLessonContentLoaded(lessonId, content) {
    setState((prev) => ({
      ...prev,
      lessonContents: { ...prev.lessonContents, [lessonId]: content },
    }));
  }

  async function handleLessonCompleted(courseId, lessonId, durationMinutes, knowledgeScore) {
    const res = await api.completeLesson(lessonId, {
      courseId,
      durationMinutes,
      knowledgeScore,
    });
    setState(res.state);
  }

  function handleNewTutorMessages(courseId, newMsgs) {
    setState((prev) => ({
      ...prev,
      tutorByCourse: {
        ...prev.tutorByCourse,
        [courseId]: [...(prev.tutorByCourse?.[courseId] || []), ...newMsgs],
      },
    }));
  }

  if (loading || !authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-violet text-white">
        <div className="tactile-card px-8 py-6 text-center space-y-3 text-ink">
          <Loader2 className="w-8 h-8 animate-spin text-violet mx-auto" />
          <p className="text-sm font-bold">Loading SkillSaathi...</p>
        </div>
      </div>
    );
  }

  if (!user && !loadError) {
    if (!showAuth) {
      return (
        <LandingView
          onGetStarted={(mode = 'register') => {
            setAuthInitialMode(mode);
            setShowAuth(true);
          }}
        />
      );
    }
    return (
      <LoginView
        languages={healthInfo.languages || []}
        defaultLanguage={language}
        initialMode={authInitialMode}
        onBack={() => setShowAuth(false)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-violet p-6">
        <div className="tactile-card p-8 max-w-md text-center space-y-4">
          <AlertCircle className="w-9 h-9 text-pink mx-auto" />
          <h1 className="text-2xl font-extrabold text-ink">Backend connection issue</h1>
          <p className="text-sm text-muted">{loadError || 'Unable to reach SkillSaathi API.'}</p>
          <button
            type="button"
            onClick={bootstrapSession}
            className="tactile-btn bg-yellow text-ink px-6 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const activeCourse = state.courses.find((c) => c.id === activeCourseId) || null;
  const tutorMessages = activeCourse ? state.tutorByCourse?.[activeCourse.id] || [] : [];

  return (
    <div className="min-h-screen bg-violet flex flex-col">
      <TopNav
        activeTab={activeTab === 'builder' ? 'dashboard' : activeTab}
        onSelectTab={setActiveTab}
        languages={state.languages}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        sarvamConfigured={state.sarvamConfigured}
        user={user}
        onLogout={handleLogout}
        onOpenAccount={() => setShowAccountModal(true)}
      />

      <main className="flex-1 w-full pb-24 md:pb-6">
        {activeTab === 'dashboard' && (
          <DashboardView
            user={user}
            state={state}
            activeCourse={activeCourse}
            onStartQuest={handleStartQuest}
            onContinueLesson={handleOpenCourse}
            onSelectCourse={handleSelectCourse}
            onOpenTutor={() => setActiveTab('tutor')}
            onOpenQuiz={() => setActiveTab('quiz')}
            onOpenInterview={() => setActiveTab('interview')}
            onOpenPractice={() => setActiveTab('practice')}
            onOpenAptitude={() => setActiveTab('aptitude')}
            onOpenFlashcards={() => setShowFlashcardsModal(true)}
            onOpenAccount={() => setShowAccountModal(true)}
          />
        )}

        {activeTab === 'practice' && <PracticeView activeCourse={activeCourse} />}

        {activeTab === 'aptitude' && <AptitudeView />}

        {activeTab === 'interview' && (
          <InterviewView language={language} sarvamConfigured={state.sarvamConfigured} />
        )}

        {activeTab === 'admin' && user?.role === 'admin' && <AdminConsoleView />}

        {activeTab === 'home' && (
          <HomeView
            state={state}
            activeCourse={activeCourse}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            onStartQuest={handleStartQuest}
            onContinueLesson={handleOpenCourse}
            onSelectCourse={handleSelectCourse}
            onOpenProgress={() => setActiveTab('quiz')}
          />
        )}

        {activeTab === 'builder' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <CourseBuilderView
              languages={state.languages}
              defaultLanguage={language}
              initialSkill={prefilledSkill}
              onGenerate={handleGenerateCourse}
              isGenerating={isGeneratingCourse}
              error={builderError}
            />
          </div>
        )}

        {activeTab === 'learn' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
            <LessonStudioView
              course={activeCourse}
              activeLessonId={activeLessonId}
              onSelectLesson={setActiveLessonId}
              lessonContents={state.lessonContents}
              lessonProgress={state.lessonProgress}
              tutorMessages={tutorMessages}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onLessonContentLoaded={handleLessonContentLoaded}
              onLessonCompleted={handleLessonCompleted}
              onNewTutorMessages={handleNewTutorMessages}
              onAskTutor={(lessonId) => {
                setActiveLessonId(lessonId);
                setActiveTab('tutor');
              }}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'tutor' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <TutorView
              course={activeCourse}
              activeLessonId={activeLessonId}
              messages={tutorMessages}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onNewMessages={handleNewTutorMessages}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <QuizArenaView
              course={activeCourse}
              courses={state.courses}
              lessonProgress={state.lessonProgress}
              quizAttempts={state.quizAttempts}
              stats={state.stats}
              achievements={state.achievements}
              language={language}
              onQuizSubmitted={(nextState) => setState(nextState)}
              onDeleteCourse={handleDeleteCourse}
              onOpenCourse={handleOpenCourse}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}
      </main>

      {showAccountModal && (
        <AccountModal
          user={user}
          languages={state.languages}
          onClose={() => setShowAccountModal(false)}
          onUserUpdated={(updated) => setUser(updated)}
          onAccountDeleted={() => {
            setShowAccountModal(false);
            setUser(null);
            setState(null);
            setActiveTab('dashboard');
          }}
        />
      )}

      {showFlashcardsModal && (
        <FlashcardsModal
          onClose={() => setShowFlashcardsModal(false)}
          onReviewed={refreshState}
        />
      )}

      <MobileBottomNav
        activeTab={activeTab === 'builder' ? 'dashboard' : activeTab}
        onSelectTab={setActiveTab}
      />
    </div>
  );
}
