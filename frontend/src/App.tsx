import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { BelieveFitProvider } from './context/BelieveFitContext';
import { FeatureUnavailableModal } from './components/common/FeatureUnavailableModal';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { OtpPage } from './pages/OtpPage';
import { OnboardingProfilePage } from './pages/OnboardingProfilePage';
import { OnboardingPreferencesPage } from './pages/OnboardingPreferencesPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkoutsPage } from './pages/WorkoutsPage';
import { ExerciseDetailPage } from './pages/ExerciseDetailPage';
import { ExerciseAnalysisPage } from './pages/ExerciseAnalysisPage';
import { ProgressPage } from './pages/ProgressPage';
import { DietPage } from './pages/DietPage';
import { ProgressImagesPage } from './pages/ProgressImagesPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

// Guest mode is preserved: unauthenticated users can complete workouts and view
// progress via localStorage fallback; cloud features activate when signed in.
const GuestOrAuthRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => children;

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/otp" element={<OtpPage />} />
      <Route path="/onboarding/profile" element={<OnboardingProfilePage />} />
      <Route path="/onboarding/preferences" element={<OnboardingPreferencesPage />} />

      <Route
        path="/dashboard"
        element={
          <GuestOrAuthRoute>
            <DashboardPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/workouts"
        element={
          <GuestOrAuthRoute>
            <WorkoutsPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/workouts/:exerciseId"
        element={
          <GuestOrAuthRoute>
            <ExerciseDetailPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/workouts/:exerciseId/analyze"
        element={
          <GuestOrAuthRoute>
            <ExerciseAnalysisPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/progress"
        element={
          <GuestOrAuthRoute>
            <ProgressPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/diet"
        element={
          <GuestOrAuthRoute>
            <DietPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/progress-images"
        element={
          <GuestOrAuthRoute>
            <ProgressImagesPage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <GuestOrAuthRoute>
            <ProfilePage />
          </GuestOrAuthRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <GuestOrAuthRoute>
            <SettingsPage />
          </GuestOrAuthRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BelieveFitProvider>
        <BrowserRouter>
          <AppRoutes />
          <FeatureUnavailableModal />
        </BrowserRouter>
      </BelieveFitProvider>
    </MotionConfig>
  );
}
