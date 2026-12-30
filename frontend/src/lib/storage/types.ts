import type { SupportedExerciseId } from '../exercise-analysis/exercises/types';
import type { RepRecord } from '../exercise-analysis/rep-detection';
import type { SmoothingMode } from '../exercise-analysis/smoothing';
import type { TimelineEvent } from '../coaching/timelineSync';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  verified: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface UserProfile {
  fullName: string;
  age: number;
  heightCm: number;
  weightKg: number;
  experienceLevel: 'Beginner' | 'Intermediate' | 'Advanced';
  primaryGoal: 'Strength' | 'Mobility & Form' | 'Calisthenics' | 'General Fitness';
  weeklySessionsTarget: number;
}

export interface FitnessPreferences {
  preferredSplit: 'Full Body' | 'Upper / Lower' | 'Push / Pull / Legs' | 'Calisthenics Skill';
  preferredDays: string[];
  equipmentAccess: string[];
  unitSystem: 'metric' | 'imperial';
  theme: 'dark' | 'light';
  smoothingMode: SmoothingMode;
  smoothingAlpha: number;
  showAngleLabels: boolean;
  audioCuePlaceholder: boolean;
}

export interface StoredExerciseSession {
  id: string;
  userId: string;
  exerciseId: SupportedExerciseId;
  completedAt: string;
  durationMs: number;
  totalReps: number;
  completedReps: number;
  holdDurationMs: number;
  averageFormScore: number | null;
  bestRepScore: number | null;
  averageConfidence: number;
  lowConfidenceFrames: number;
  dominantFeedback: string;
  reps: RepRecord[];
  timelineEvents?: TimelineEvent[];
}

export interface DietMealEntry {
  id: string;
  date: string;
  mealType: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface ProgressImageEntry {
  id: string;
  date: string;
  label: string;
  notes: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface BelieveFitStore {
  user: UserAccount | null;
  profile: UserProfile;
  preferences: FitnessPreferences;
  sessions: StoredExerciseSession[];
  meals: DietMealEntry[];
  waterGlasses: number;
  progressImages: ProgressImageEntry[];
}
