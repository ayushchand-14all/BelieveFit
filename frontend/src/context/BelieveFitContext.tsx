import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { loadStore, saveStore, syncSessionToBackend } from '../lib/storage/repository';
import { getSupabaseClient } from '../lib/storage/supabaseClient';
import type {
  BelieveFitStore,
  DietMealEntry,
  FitnessPreferences,
  ProgressImageEntry,
  StoredExerciseSession,
  UserAccount,
  UserProfile,
} from '../lib/storage/types';
import type { SessionSummary } from '../lib/exercise-analysis/controller';

export interface UnavailableFeatureInfo {
  title: string;
  description: string;
  reason: string;
}

export const UNAVAILABLE_FEATURES: Record<string, UnavailableFeatureInfo> = {
  aiCoach: {
    title: 'AI Coach — Coming Soon',
    description:
      'Conversational coaching powered by session history and movement trends is planned for a future release.',
    reason:
      'This prototype does not connect a live chatbot or fake AI model. Rule-based camera feedback runs directly on your device today.',
  },
  advancedMl: {
    title: 'Advanced ML Body Analysis',
    description:
      'Temporal neural classifiers (LSTM / GCN / Transformer) trained on licensed, subject-split datasets.',
    reason:
      'BelieveFit currently ships with the modular pose-to-feature interface so validated ML models can plug in later without claiming untested accuracy.',
  },
  barbellTracking: {
    title: 'Automatic Barbell Tracking',
    description: 'Automated bar path velocity and plate tracking overlays for compound lifts.',
    reason:
      'Barbell detection requires dedicated object-tracking weights beyond standard MediaPipe Pose Landmarker landmarks.',
  },
  biomechanics3d: {
    title: 'Advanced 3D Biomechanics',
    description: 'Multi-camera synchronized skeletal reconstruction and joint torque estimation.',
    reason:
      'Single consumer webcams cannot reliably measure exact depth, rotational shear, or external joint load.',
  },
  medicalAnalysis: {
    title: 'Medical & Clinical Evaluation',
    description: 'Injury diagnosis, rehabilitation clearance, and physiotherapist assessment.',
    reason:
      'BelieveFit provides camera-based fitness technique guidance and is not a medical device.',
  },
};

interface BelieveFitContextValue {
  store: BelieveFitStore;
  pendingEmail: string | null;
  unavailableFeature: UnavailableFeatureInfo | null;
  openUnavailable: (keyOrInfo: keyof typeof UNAVAILABLE_FEATURES | UnavailableFeatureInfo) => void;
  closeUnavailable: () => void;
  signIn: (email: string, fullName?: string) => void;
  signUp: (email: string, fullName: string) => void;
  verifyOtp: (code: string) => boolean;
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboardingProfile: (profile: UserProfile) => void;
  updatePreferences: (patch: Partial<FitnessPreferences>) => void;
  completeOnboardingPreferences: (prefs: FitnessPreferences) => void;
  signOut: () => void;
  saveCompletedSession: (summary: SessionSummary) => StoredExerciseSession;
  addMeal: (meal: Omit<DietMealEntry, 'id'>) => void;
  removeMeal: (mealId: string) => void;
  setWaterGlasses: (count: number) => void;
  addProgressImage: (entry: Omit<ProgressImageEntry, 'id'>) => void;
  removeProgressImage: (id: string) => void;
  resetDemoData: () => void;
}

const BelieveFitContext = createContext<BelieveFitContextValue | null>(null);

export const BelieveFitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [store, setStore] = useState<BelieveFitStore>(() => {
    const loaded = loadStore();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && !loaded.user) {
        loaded.user = {
          id: 'demo-athlete',
          email: 'alex@believefit.app',
          fullName: loaded.profile.fullName,
          verified: true,
          onboardingCompleted: true,
          createdAt: new Date().toISOString(),
        };
      }
    }
    return loaded;
  });

  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [unavailableFeature, setUnavailableFeature] = useState<UnavailableFeatureInfo | null>(null);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    const html = document.documentElement;
    if (store.preferences.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [store.preferences.theme]);

  const openUnavailable = useCallback(
    (keyOrInfo: keyof typeof UNAVAILABLE_FEATURES | UnavailableFeatureInfo) => {
      if (typeof keyOrInfo === 'string') {
        setUnavailableFeature(UNAVAILABLE_FEATURES[keyOrInfo] ?? UNAVAILABLE_FEATURES.aiCoach);
      } else {
        setUnavailableFeature(keyOrInfo);
      }
    },
    []
  );

  const closeUnavailable = useCallback(() => setUnavailableFeature(null), []);

  const signIn = useCallback((email: string, fullName?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    setPendingEmail(cleanEmail);
    setStore((prev) => ({
      ...prev,
      user: {
        id: 'demo-athlete',
        email: cleanEmail,
        fullName: fullName?.trim() || prev.profile.fullName,
        verified: true,
        onboardingCompleted: true,
        createdAt: prev.user?.createdAt ?? new Date().toISOString(),
      },
      profile: fullName?.trim() ? { ...prev.profile, fullName: fullName.trim() } : prev.profile,
    }));
  }, []);

  const signUp = useCallback((email: string, fullName: string) => {
    const cleanEmail = email.trim().toLowerCase();
    setPendingEmail(cleanEmail);
    setStore((prev) => ({
      ...prev,
      user: {
        id: `athlete-${Date.now()}`,
        email: cleanEmail,
        fullName: fullName.trim(),
        verified: false,
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      },
      profile: {
        ...prev.profile,
        fullName: fullName.trim(),
      },
    }));
  }, []);

  const verifyOtp = useCallback((code: string) => {
    const valid = /^\d{6}$/.test(code.trim());
    if (!valid) {
      return false;
    }
    setStore((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, verified: true } : null,
    }));
    return true;
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setStore((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      user:
        prev.user && patch.fullName
          ? { ...prev.user, fullName: patch.fullName }
          : prev.user,
    }));
  }, []);

  const completeOnboardingProfile = useCallback((profile: UserProfile) => {
    setStore((prev) => ({
      ...prev,
      profile,
      user: prev.user ? { ...prev.user, fullName: profile.fullName } : null,
    }));
  }, []);

  const updatePreferences = useCallback((patch: Partial<FitnessPreferences>) => {
    setStore((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const completeOnboardingPreferences = useCallback((prefs: FitnessPreferences) => {
    setStore((prev) => ({
      ...prev,
      preferences: prefs,
      user: prev.user ? { ...prev.user, onboardingCompleted: true, verified: true } : null,
    }));
  }, []);

  const signOut = useCallback(() => {
    setPendingEmail(null);
    setStore((prev) => ({ ...prev, user: null }));
    void getSupabaseClient()?.auth.signOut().catch(() => {
      // Ignore network errors when clearing remote session
    });
  }, []);

  const saveCompletedSession = useCallback(
    (summary: SessionSummary): StoredExerciseSession => {
      const entry: StoredExerciseSession = {
        id: `sess-${Date.now()}`,
        userId: store.user?.id ?? 'demo-athlete',
        exerciseId: summary.exerciseId,
        completedAt: summary.completedAt,
        durationMs: summary.durationMs,
        totalReps: summary.totalReps,
        completedReps: summary.completedReps,
        holdDurationMs: summary.holdDurationMs,
        averageFormScore: summary.averageFormScore,
        bestRepScore: summary.bestRepScore,
        averageConfidence: summary.averageConfidence,
        lowConfidenceFrames: summary.lowConfidenceFrames,
        dominantFeedback: summary.dominantFeedback,
        reps: summary.reps,
        ...(summary.timelineEvents !== undefined
          ? { timelineEvents: summary.timelineEvents }
          : {}),
      };
      setStore((prev) => ({
        ...prev,
        sessions: [entry, ...prev.sessions],
      }));
      void syncSessionToBackend(entry);
      return entry;
    },
    [store.user?.id]
  );

  const addMeal = useCallback((meal: Omit<DietMealEntry, 'id'>) => {
    setStore((prev) => ({
      ...prev,
      meals: [{ ...meal, id: `meal-${Date.now()}` }, ...prev.meals],
    }));
  }, []);

  const removeMeal = useCallback((mealId: string) => {
    setStore((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== mealId),
    }));
  }, []);

  const setWaterGlasses = useCallback((count: number) => {
    setStore((prev) => ({
      ...prev,
      waterGlasses: Math.max(0, Math.min(16, count)),
    }));
  }, []);

  const addProgressImage = useCallback((entry: Omit<ProgressImageEntry, 'id'>) => {
    setStore((prev) => ({
      ...prev,
      progressImages: [{ ...entry, id: `img-${Date.now()}` }, ...prev.progressImages],
    }));
  }, []);

  const removeProgressImage = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      progressImages: prev.progressImages.filter((item) => item.id !== id),
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem('believefit_state_v2');
    const fresh = loadStore();
    setStore((prev) => ({ ...fresh, user: prev.user }));
  }, []);

  const value = useMemo<BelieveFitContextValue>(
    () => ({
      store,
      pendingEmail,
      unavailableFeature,
      openUnavailable,
      closeUnavailable,
      signIn,
      signUp,
      verifyOtp,
      updateProfile,
      completeOnboardingProfile,
      updatePreferences,
      completeOnboardingPreferences,
      signOut,
      saveCompletedSession,
      addMeal,
      removeMeal,
      setWaterGlasses,
      addProgressImage,
      removeProgressImage,
      resetDemoData,
    }),
    [
      store,
      pendingEmail,
      unavailableFeature,
      openUnavailable,
      closeUnavailable,
      signIn,
      signUp,
      verifyOtp,
      updateProfile,
      completeOnboardingProfile,
      updatePreferences,
      completeOnboardingPreferences,
      signOut,
      saveCompletedSession,
      addMeal,
      removeMeal,
      setWaterGlasses,
      addProgressImage,
      removeProgressImage,
      resetDemoData,
    ]
  );

  return <BelieveFitContext.Provider value={value}>{children}</BelieveFitContext.Provider>;
};

export function useBelieveFit(): BelieveFitContextValue {
  const ctx = useContext(BelieveFitContext);
  if (!ctx) {
    throw new Error('useBelieveFit must be used within BelieveFitProvider');
  }
  return ctx;
}
