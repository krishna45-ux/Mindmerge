/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AnimatePresence } from 'motion/react';
import { AppContextProvider, useAppContext } from './context/AppContext';
import { Home, Upload, Eye, GraduationCap, AlertTriangle, BookOpen } from 'lucide-react';

// Error Boundary & Suspense loader
import ErrorBoundary from './components/ErrorBoundary';
import ScreenLoader from './components/ScreenLoader';

import LandingPage from './components/LandingPage';
const TeacherDashboard = lazy(() => import('./components/TeacherDashboard'));
const TeacherReview = lazy(() => import('./components/TeacherReview'));
const StudentHub = lazy(() => import('./components/StudentHub'));
const NotFoundPage = lazy(() => import('./components/NotFoundPage'));

type AppStage = 'landing' | 'teacher-upload' | 'teacher-review' | 'student-view' | '404';

function AppContent() {
  const { user, profile, loading, logout, completeOAuthOnboarding } = useAppContext();
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Restore previous stage only for the active browser tab session
  const [currentStage, setCurrentStage] = useState<AppStage>(() => {
    try {
      const saved = sessionStorage.getItem('mindmerge_app_stage');
      if (saved && ['landing', 'teacher-upload', 'teacher-review', 'student-view', '404'].includes(saved)) {
        return saved as AppStage;
      }
    } catch {}
    return 'landing';
  });

  const [devStageOverride, setDevStageOverride] = useState(false);
  const [prevUserId, setPrevUserId] = useState<string | null>(() => (user && profile ? user.id : null));

  const setStageAndPersist = (stage: AppStage) => {
    setCurrentStage(stage);
    try {
      sessionStorage.setItem('mindmerge_app_stage', stage);
    } catch {}
  };

  useEffect(() => {
    if (loading) return;
    const currentId = user?.id || null;
    if (currentId && profile) {
      if (currentId !== prevUserId) {
        setPrevUserId(currentId);
        setDevStageOverride(false);
        setStageAndPersist(profile.role === 'teacher' ? 'teacher-upload' : 'student-view');
      } else if (!devStageOverride) {
        if (profile.role === 'teacher' && currentStage === 'student-view') {
          setStageAndPersist('teacher-upload');
        } else if (
          profile.role === 'student' &&
          (currentStage === 'teacher-upload' || currentStage === 'teacher-review')
        ) {
          setStageAndPersist('student-view');
        }
      }
    } else if (!currentId) {
      if (prevUserId !== null) {
        setPrevUserId(null);
      }
      if (!devStageOverride && currentStage !== 'landing' && currentStage !== '404') {
        setStageAndPersist('landing');
      }
    }
  }, [user, profile, loading, prevUserId, devStageOverride, currentStage]);

  const handleLogout = async () => {
    setDevStageOverride(false);
    await logout();
    setStageAndPersist('landing');
  };

  const handleSelectOAuthRole = async (role: 'teacher' | 'student') => {
    setOnboardingError(null);
    setOnboardingLoading(true);
    try {
      await completeOAuthOnboarding(role);
      setStageAndPersist(role === 'teacher' ? 'teacher-upload' : 'student-view');
    } catch (err: any) {
      setOnboardingError(err?.message || 'Could not save your workspace role.');
    } finally {
      setOnboardingLoading(false);
    }
  };

  if (!loading && user && profile && profile.role_selected === false) {
    return (
      <div className="min-h-dvh bg-[#FAF7F2] text-[#2C1A12] flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-3xl shadow-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F5EFE6] border border-[#E2D5C3] flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6 text-[#C26D43]" />
            </div>
            <h1 className="font-serif text-2xl font-bold text-[#2C1A12]">
              Welcome, {profile.name}
            </h1>
            <p className="text-sm text-[#6D6056]">
              Choose your primary MindMerge AI workspace to finish setting up your Google sign-in.
            </p>
          </div>

          {onboardingError && (
            <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">
              {onboardingError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={onboardingLoading}
              onClick={() => handleSelectOAuthRole('teacher')}
              className="p-5 rounded-2xl border-2 border-[#EDE4D8] hover:border-[#C26D43] bg-[#FAF7F2] hover:bg-[#F5EFE6] text-left transition-all space-y-2 cursor-pointer disabled:opacity-50"
            >
              <BookOpen className="w-6 h-6 text-[#C26D43]" />
              <div className="font-serif font-bold text-lg text-[#2C1A12]">Teacher</div>
              <p className="text-xs text-[#6D6056]">
                Upload PDFs, generate study notes, quizzes &amp; flashcards, and earn coins.
              </p>
            </button>

            <button
              type="button"
              disabled={onboardingLoading}
              onClick={() => handleSelectOAuthRole('student')}
              className="p-5 rounded-2xl border-2 border-[#EDE4D8] hover:border-[#C26D43] bg-[#FAF7F2] hover:bg-[#F5EFE6] text-left transition-all space-y-2 cursor-pointer disabled:opacity-50"
            >
              <GraduationCap className="w-6 h-6 text-[#C26D43]" />
              <div className="font-serif font-bold text-lg text-[#2C1A12]">Student</div>
              <p className="text-xs text-[#6D6056]">
                Read notes, ask the AI tutor, take quizzes, rate guides, and earn coins.
              </p>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full text-xs font-semibold text-[#8A7D73] hover:text-[#2C1A12] py-2 cursor-pointer"
          >
            Sign out and switch account
          </button>
        </div>
      </div>
    );
  }

  const stages: { key: AppStage; label: string; icon: React.ReactNode }[] = [
    { key: 'landing', label: 'Home', icon: <Home className="w-3.5 h-3.5" /> },
    { key: 'teacher-upload', label: 'Upload', icon: <Upload className="w-3.5 h-3.5" /> },
    { key: 'teacher-review', label: 'Review', icon: <Eye className="w-3.5 h-3.5" /> },
    { key: 'student-view', label: 'Student', icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { key: '404', label: '404 Demo', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="page-shell min-h-screen">
      <Suspense fallback={<ScreenLoader message="Loading Workspace..." submessage="Preparing notes, models, and study aids" />}>
        <AnimatePresence mode="wait">
          {currentStage === 'landing' && (
            <ErrorBoundary key="landing">
              <LandingPage
                onSelectRole={(role) => setStageAndPersist(role === 'teacher' ? 'teacher-upload' : 'student-view')}
              />
            </ErrorBoundary>
          )}
          {currentStage === 'teacher-upload' && (
            <ErrorBoundary key="teacher-upload">
              <TeacherDashboard
                onGenerate={() => setStageAndPersist('teacher-review')}
                onPublishDirectly={() => setStageAndPersist('teacher-upload')}
                onLogout={handleLogout}
              />
            </ErrorBoundary>
          )}
          {currentStage === 'teacher-review' && (
            <ErrorBoundary key="teacher-review">
              <TeacherReview
                onPublish={() => setStageAndPersist('teacher-upload')}
                onBack={() => setStageAndPersist('teacher-upload')}
              />
            </ErrorBoundary>
          )}
          {currentStage === 'student-view' && (
            <ErrorBoundary key="student-view">
              <StudentHub
                onLogout={handleLogout}
              />
            </ErrorBoundary>
          )}
          {currentStage === '404' && (
            <ErrorBoundary key="404">
              <NotFoundPage
                onBackToHome={() => setStageAndPersist('landing')}
              />
            </ErrorBoundary>
          )}
        </AnimatePresence>
      </Suspense>

      {/* Development-only Navigation — hidden in production builds */}
      {import.meta.env.DEV && (
        <div className="fixed bottom-3 right-3 max-w-[calc(100vw-1.5rem)] overflow-x-auto hide-scrollbar flex gap-1 z-50 bg-white/90 backdrop-blur-md p-1.5 rounded-full shadow-xl border border-[#EDE4D8]">
          {stages.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                setDevStageOverride(true);
                setStageAndPersist(s.key);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full transition-all duration-200 ${currentStage === s.key
                ? 'bg-[#684736] text-white shadow-md'
                : 'text-[#6D6056] hover:bg-[#F5EFE6] hover:text-[#2C1A12]'
                }`}
            >
              {s.icon}
              <span className="hidden sm:inline">{s.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContextProvider>
        <AppContent />
      </AppContextProvider>
    </ErrorBoundary>
  );
}
