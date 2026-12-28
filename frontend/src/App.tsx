import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { BelieveFitProvider, useBelieveFit } from './context/BelieveFitContext';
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

const ProtectedRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { store } = useBelieveFit();
  if (!store.user) {
    return <Navigate to="/auth" replace />;
  }
  return children;
};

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
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workouts"
        element={
          <ProtectedRoute>
            <WorkoutsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workouts/:exerciseId"
        element={
          <ProtectedRoute>
            <ExerciseDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workouts/:exerciseId/analyze"
        element={
          <ProtectedRoute>
            <ExerciseAnalysisPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/progress"
        element={
          <ProtectedRoute>
            <ProgressPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/diet"
        element={
          <ProtectedRoute>
            <DietPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/progress-images"
        element={
          <ProtectedRoute>
            <ProgressImagesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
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
