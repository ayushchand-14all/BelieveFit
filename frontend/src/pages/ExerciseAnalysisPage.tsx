import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Pause,
  Play,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import {
  PoseSkeletonCanvas,
  type PoseSkeletonCanvasHandle,
} from '../components/exercise-analysis/PoseSkeletonCanvas';
import { LiveFeedbackPanel } from '../components/LiveFeedbackPanel';
import { PersonalBestModal } from '../components/PersonalBestModal';
import { CompareWithBest } from '../components/CompareWithBest';
import { AICoachCard } from '../components/AICoachCard';
import { InteractiveButton } from '../components/ui/InteractiveButton';
import { useBelieveFit } from '../context/BelieveFitContext';
import { useVoiceCoach } from '../hooks/useVoiceCoach';
import {
  buildJointAngleReadouts,
  deriveFormStatus,
  getCoachingFeedbackMeta,
  type CoachingFeedbackMeta,
  type FormStatus,
  type MistakeFeedItem,
} from '../lib/coaching/coachingCues';
import {
  ClientTimelineRecorder,
  getPrimaryActiveTimelineEvent,
  normalizeTimelineEvents,
  type TimelineEvent,
} from '../lib/coaching/timelineSync';
import { EXERCISE_REGISTRY } from '../lib/exercise-analysis/exercises/registry';
import type { SupportedExerciseId } from '../lib/exercise-analysis/exercises/types';
import {
  ExerciseAnalysisController,
  type ControllerFrameSnapshot,
  type SessionSummary,
} from '../lib/exercise-analysis/controller';
import { generateSyntheticPoseFrame, type SyntheticPoseMode } from '../lib/exercise-analysis/syntheticPose';
import { MediaPipePoseEngine } from '../lib/pose/mediaPipeEngine';
import { classifyConfidence, classifyFormScore } from '../lib/exercise-analysis/scoring';
import {
  compressWorkoutVideo,
  formatBytes,
  VIDEO_FILE_ACCEPT_ATTR,
  VideoCompressionError,
  type CompressedVideoResult,
} from '../lib/utils/videoUpload';
import { getSupabaseAuthUser, saveWorkoutSession } from '../services/workoutHistory';
import {
  getPersonalBest,
  isScoreDipBelowPB,
  uploadPBClip,
  upsertPersonalBest,
  type PBClipUploadResult,
  type PersonalBestRecord,
} from '../services/personalBests';

type AnalysisStage = 'setup' | 'compressing' | 'initializing' | 'active' | 'summary';
type InputSource = 'webcam' | 'video' | 'simulated';
type ErrorContext = 'camera' | 'video' | 'canceled';

interface BackendWorkoutReview {
  workoutId: string;
  loading: boolean;
  error: string | null;
  videoUrl: string | null;
  timelineEvents: TimelineEvent[];
  exerciseLabel?: string;
  averageScore: number | null;
  repCount: number;
}

const UI_TELEMETRY_INTERVAL_MS = 250;
const MISTAKE_FEED_REPEAT_GUARD_MS = 4000;
const MISTAKE_FEED_MAX_ITEMS = 25;

function extractActiveCoachingMetas(snap: ControllerFrameSnapshot): CoachingFeedbackMeta[] {
  if (snap.result.isLowConfidence) {
    return [];
  }
  const metas: CoachingFeedbackMeta[] = [];
  for (const item of snap.activeFeedback) {
    const meta = getCoachingFeedbackMeta(item.code, item.message, item.severity);
    if (meta) {
      metas.push(meta);
    }
  }
  // Prefer high-priority safety cues before normal cues.
  metas.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority === 'high' ? -1 : 1;
    }
    return 0;
  });
  return metas;
}

export const ExerciseAnalysisPage: React.FC = () => {
  const { exerciseId } = useParams<{ exerciseId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { store, saveCompletedSession, openUnavailable } = useBelieveFit();
  const voiceCoach = useVoiceCoach(false);
  const workoutIdParam = searchParams.get('workoutId');

  const resolvedId: SupportedExerciseId =
    exerciseId && exerciseId in EXERCISE_REGISTRY ? (exerciseId as SupportedExerciseId) : 'squat';
  const def = EXERCISE_REGISTRY[resolvedId];

  const [stage, setStage] = useState<AnalysisStage>('setup');
  const [source, setSource] = useState<InputSource>('webcam');
  const [simMode, setSimMode] = useState<SyntheticPoseMode>('good');
  const [isPaused, setIsPaused] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [errorContext, setErrorContext] = useState<ErrorContext>('camera');
  const [optimizeVideo, setOptimizeVideo] = useState(true);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [compressionProcessedSec, setCompressionProcessedSec] = useState<number | null>(null);
  const [compressingFileMeta, setCompressingFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [compressionResult, setCompressionResult] = useState<CompressedVideoResult | null>(null);
  const [sessionElapsedS, setSessionElapsedS] = useState(0);
  const [snapshot, setSnapshot] = useState<ControllerFrameSnapshot | null>(null);
  const [formStatus, setFormStatus] = useState<FormStatus>('good');
  const [mistakeFeed, setMistakeFeed] = useState<MistakeFeedItem[]>([]);
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [videoCurrentTimeSec, setVideoCurrentTimeSec] = useState(0);
  const [isAnalyzingVideo, setIsAnalyzingVideo] = useState(false);
  const [reviewVideoUrl, setReviewVideoUrl] = useState<string | null>(null);
  const [backendReview, setBackendReview] = useState<BackendWorkoutReview | null>(null);
  const [backendVideoTimeSec, setBackendVideoTimeSec] = useState(0);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 480 });
  const [pbModalOpen, setPbModalOpen] = useState(false);
  const [pbNewScore, setPbNewScore] = useState<number>(0);
  const [pbPreviousScore, setPbPreviousScore] = useState<number | null>(null);
  const [pbPreviousClipPath, setPbPreviousClipPath] = useState<string | null>(null);
  const [pbAuthUserId, setPbAuthUserId] = useState<string | null>(null);
  const [pbHasClip, setPbHasClip] = useState(false);
  const [compareBest, setCompareBest] = useState<PersonalBestRecord | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const poseCanvasRef = useRef<PoseSkeletonCanvasHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const summaryVideoRef = useRef<HTMLVideoElement | null>(null);
  const backendVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const engineRef = useRef<MediaPipePoseEngine | null>(null);
  const controllerRef = useRef<ExerciseAnalysisController | null>(null);
  const latestSnapshotRef = useRef<ControllerFrameSnapshot | null>(null);
  const lastFormStatusRef = useRef<FormStatus>('good');
  const rafRef = useRef<number | null>(null);
  const startWallRef = useRef<number>(0);
  const lastUiCommitRef = useRef<number>(0);
  const mistakeFeedRef = useRef<MistakeFeedItem[]>([]);
  const lastMistakeLoggedAtRef = useRef<Map<string, number>>(new Map());
  const mistakeSeqRef = useRef<number>(0);
  const timelineRecorderRef = useRef<ClientTimelineRecorder | null>(null);
  const maxAnalyzedVideoSecRef = useRef<number>(0);
  const lastProcessedVideoTimeRef = useRef<number>(-1);
  const videoFinalizedRef = useRef<boolean>(false);
  const sessionSavedRef = useRef<boolean>(false);
  const clientSessionIdRef = useRef<string>('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const sessionVideoBlobRef = useRef<Blob | null>(null);
  const pbEvaluatedRef = useRef<boolean>(false);
  const pausedRef = useRef(false);
  const simModeRef = useRef<SyntheticPoseMode>('good');
  const videoUrlRef = useRef<string | null>(null);
  const reviewVideoUrlRef = useRef<string | null>(null);
  const compressionAbortRef = useRef<AbortController | null>(null);
  const voiceCoachRef = useRef(voiceCoach);
  voiceCoachRef.current = voiceCoach;

  const stopWebcamRecorder = useCallback((): Promise<Blob | null> => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (!recorder || recorder.state === 'inactive') {
      return Promise.resolve(sessionVideoBlobRef.current);
    }
    return new Promise<Blob | null>((resolve) => {
      const finish = () => {
        if (recordedChunksRef.current.length > 0) {
          const mime = recorder.mimeType || 'video/webm';
          const blob = new Blob(recordedChunksRef.current, { type: mime });
          if (blob.size > 0) {
            sessionVideoBlobRef.current = blob;
          }
        }
        resolve(sessionVideoBlobRef.current);
      };
      recorder.addEventListener('stop', finish, { once: true });
      try {
        recorder.stop();
      } catch {
        finish();
      }
    });
  }, []);

  const startWebcamRecorder = useCallback((stream: MediaStream) => {
    recordedChunksRef.current = [];
    sessionVideoBlobRef.current = null;
    if (typeof MediaRecorder === 'undefined') {
      return;
    }
    try {
      const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const mimeType = candidates.find(
        (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_200_000 })
        : new MediaRecorder(stream, { videoBitsPerSecond: 1_200_000 });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.start(500);
      mediaRecorderRef.current = recorder;
    } catch {
      mediaRecorderRef.current = null;
    }
  }, []);

  const evaluatePersonalBest = useCallback(async (built: SessionSummary) => {
    if (pbEvaluatedRef.current || built.averageFormScore === null) {
      return;
    }
    pbEvaluatedRef.current = true;
    const todayScore = built.averageFormScore;
    const angles = built.avgJointAngles ?? {};

    const [prevPB, authUser] = await Promise.all([
      getPersonalBest(built.exerciseId),
      getSupabaseAuthUser(),
    ]);

    setPbAuthUserId(authUser?.id ?? null);

    if (!prevPB || todayScore > prevPB.best_score) {
      setCompareBest(null);
      setPbPreviousScore(prevPB ? prevPB.best_score : null);
      setPbPreviousClipPath(prevPB?.clip_storage_path ?? null);
      setPbNewScore(todayScore);
      setPbHasClip(Boolean(sessionVideoBlobRef.current));
      // Always auto-save PB score and reference angles immediately.
      await upsertPersonalBest(built.exerciseId, todayScore, angles);
      setPbModalOpen(true);
    } else if (isScoreDipBelowPB(todayScore, prevPB.best_score, 10)) {
      setCompareBest(prevPB);
    } else {
      setCompareBest(null);
    }
  }, []);

  const persistWorkoutSummary = useCallback(
    (built: SessionSummary, workoutSource: 'live' | 'upload') => {
      if (sessionSavedRef.current) {
        return;
      }
      sessionSavedRef.current = true;
      built.source = workoutSource;
      saveCompletedSession(built);
      void saveWorkoutSession({
        clientSessionId: clientSessionIdRef.current || undefined,
        exercise_type: built.exerciseId,
        accuracy_score: built.averageFormScore ?? 0,
        reps: built.completedReps,
        duration_seconds: Math.max(0, Math.round(built.durationMs / 1000)),
        avg_joint_angles: built.avgJointAngles ?? {},
        error_breakdown: built.errorBreakdown ?? [],
        source: workoutSource,
        created_at: built.completedAt,
      });
    },
    [saveCompletedSession]
  );

  const getTimelineRecorder = useCallback((): ClientTimelineRecorder => {
    if (!timelineRecorderRef.current) {
      timelineRecorderRef.current = new ClientTimelineRecorder();
    }
    return timelineRecorderRef.current;
  }, []);

  const {
    isSupported: isVoiceSupported,
    isMuted: isVoiceMuted,
    toggleMute: toggleVoiceMute,
    speakCue,
    syncActiveIssues,
    stopSpeaking,
  } = voiceCoach;

  useEffect(() => {
    pausedRef.current = isPaused;
    if (isPaused) {
      stopSpeaking();
    }
  }, [isPaused, stopSpeaking]);

  useEffect(() => {
    simModeRef.current = simMode;
  }, [simMode]);

  useEffect(() => {
    if (!workoutIdParam) {
      setBackendReview(null);
      return;
    }

    const abortController = new AbortController();
    setBackendVideoTimeSec(0);
    setBackendReview({
      workoutId: workoutIdParam,
      loading: true,
      error: null,
      videoUrl: null,
      timelineEvents: [],
      averageScore: null,
      repCount: 0,
    });

    void (async () => {
      try {
        const res = await fetch(`/api/workouts/${encodeURIComponent(workoutIdParam)}`, {
          signal: abortController.signal,
        });
        if (!res.ok) {
          throw new Error(
            res.status === 401
              ? 'Sign in to view this saved workout review.'
              : 'Could not load the requested workout review.'
          );
        }
        const data = (await res.json()) as {
          exercise?: string;
          avg_score?: number;
          total_reps?: number;
          rep_count?: number;
          report?: {
            exercise?: string;
            overall_score?: number;
            total_reps?: number;
            timeline_events?: unknown;
            video_url?: string | null;
            original_video_url?: string | null;
            form_video_url?: string | null;
          };
        };
        const report = data?.report;
        const normalizedEvents = normalizeTimelineEvents(report?.timeline_events);
        const videoUrl =
          report?.video_url || report?.original_video_url || report?.form_video_url || null;
        const rawScore = report?.overall_score ?? data?.avg_score;
        const averageScore =
          typeof rawScore === 'number' && Number.isFinite(rawScore) ? Math.round(rawScore) : null;
        const rawReps = data?.total_reps ?? report?.total_reps ?? data?.rep_count;
        const repCount = typeof rawReps === 'number' && Number.isFinite(rawReps) ? rawReps : 0;

        setBackendReview({
          workoutId: workoutIdParam,
          loading: false,
          error: null,
          videoUrl,
          timelineEvents: normalizedEvents,
          exerciseLabel: report?.exercise || data?.exercise,
          averageScore,
          repCount,
        });
      } catch (err) {
        if (abortController.signal.aborted) {
          return;
        }
        setBackendReview({
          workoutId: workoutIdParam,
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to load saved workout review.',
          videoUrl: null,
          timelineEvents: [],
          averageScore: null,
          repCount: 0,
        });
      }
    })();

    return () => {
      abortController.abort();
    };
  }, [workoutIdParam]);

  const clearReviewVideoUrl = useCallback(() => {
    if (reviewVideoUrlRef.current) {
      URL.revokeObjectURL(reviewVideoUrlRef.current);
      reviewVideoUrlRef.current = null;
    }
    setReviewVideoUrl(null);
  }, []);

  const stopMediaAndLoop = useCallback(
    (options?: { preserveVideoUrl?: boolean }) => {
      stopSpeaking();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder teardown errors
        }
      }
      mediaRecorderRef.current = null;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      }
      if (videoUrlRef.current) {
        if (!options?.preserveVideoUrl) {
          URL.revokeObjectURL(videoUrlRef.current);
        }
        videoUrlRef.current = null;
      }
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
    },
    [stopSpeaking]
  );

  useEffect(() => {
    return () => {
      compressionAbortRef.current?.abort();
      compressionAbortRef.current = null;
      stopMediaAndLoop();
      clearReviewVideoUrl();
    };
  }, [clearReviewVideoUrl, stopMediaAndLoop]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [stage]);

  const beginController = useCallback(() => {
    const ctrl = new ExerciseAnalysisController(resolvedId, {
      smoothingMode: store.preferences.smoothingMode,
      smoothingAlpha: store.preferences.smoothingAlpha,
    });
    controllerRef.current = ctrl;
    latestSnapshotRef.current = null;
    lastFormStatusRef.current = 'good';
    mistakeFeedRef.current = [];
    lastMistakeLoggedAtRef.current.clear();
    mistakeSeqRef.current = 0;
    getTimelineRecorder().reset();
    maxAnalyzedVideoSecRef.current = 0;
    lastProcessedVideoTimeRef.current = -1;
    videoFinalizedRef.current = false;
    sessionSavedRef.current = false;
    pbEvaluatedRef.current = false;
    sessionVideoBlobRef.current = null;
    recordedChunksRef.current = [];
    clientSessionIdRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    startWallRef.current = performance.now();
    lastUiCommitRef.current = 0;
    pausedRef.current = false;
    stopSpeaking();
    setIsPaused(false);
    setSummary(null);
    setSnapshot(null);
    setFormStatus('good');
    setMistakeFeed([]);
    setTimelineEvents([]);
    setVideoCurrentTimeSec(0);
    setSessionElapsedS(0);
    setPbModalOpen(false);
    setPbHasClip(false);
    setCompareBest(null);
  }, [
    getTimelineRecorder,
    resolvedId,
    stopSpeaking,
    store.preferences.smoothingAlpha,
    store.preferences.smoothingMode,
  ]);

  const runAnalysisLoop = useCallback(
    (activeSource: InputSource) => {
      const tick = (now: number) => {
        if (controllerRef.current) {
          const video = videoRef.current;
          if (activeSource === 'video' && video && video.ended && !videoFinalizedRef.current) {
            videoFinalizedRef.current = true;
            const finalized = getTimelineRecorder().finalize();
            setTimelineEvents(finalized);
            setIsAnalyzingVideo(false);
            setVideoCurrentTimeSec(video.currentTime);
            stopSpeaking();
            const built = controllerRef.current.buildSummary();
            built.timelineEvents = finalized;
            persistWorkoutSummary(built, 'upload');
          } else if (!pausedRef.current) {
            const elapsedMs = now - startWallRef.current;
            let snap: ControllerFrameSnapshot | null = null;
            let videoTimeSec = 0;

            if (activeSource === 'simulated') {
              const frame = generateSyntheticPoseFrame(resolvedId, elapsedMs, simModeRef.current);
              snap = controllerRef.current.processPoseFrame(frame);
            } else if (activeSource === 'video') {
              const engine = engineRef.current;
              // Process uploaded video frames strictly forward once while actively playing.
              if (
                video &&
                engine &&
                video.readyState >= 2 &&
                !video.paused &&
                !video.seeking &&
                !video.ended &&
                !videoFinalizedRef.current &&
                video.currentTime > lastProcessedVideoTimeRef.current
              ) {
                const frame = engine.processFrame(video, now);
                if (frame) {
                  videoTimeSec = video.currentTime;
                  lastProcessedVideoTimeRef.current = videoTimeSec;
                  if (videoTimeSec > maxAnalyzedVideoSecRef.current) {
                    maxAnalyzedVideoSecRef.current = videoTimeSec;
                  }
                  snap = controllerRef.current.processPoseFrame(frame);
                }
              }
            } else {
              const engine = engineRef.current;
              if (video && engine && video.readyState >= 2 && !video.ended) {
                const frame = engine.processFrame(video, now);
                if (frame) {
                  snap = controllerRef.current.processPoseFrame(frame);
                }
              }
            }

            if (snap) {
              latestSnapshotRef.current = snap;

              // Paint pose skeleton directly to canvas every frame with zero React setState overhead.
              poseCanvasRef.current?.renderFrame({
                landmarks: snap.smoothedLandmarks,
                jointStatuses: snap.result.jointStatuses,
                angleLabels: snap.result.angleLabels,
                isLowConfidence: snap.result.isLowConfidence,
              });

              const activeMetas = extractActiveCoachingMetas(snap);
              const nextFormStatus = deriveFormStatus(
                activeMetas,
                snap.result.formScore,
                snap.result.isLowConfidence
              );
              const activeCodes = activeMetas.map((meta) => meta.code);

              // Run voice-coach persistence (800ms), cooldown (4500ms), and high-priority override at frame rate.
              syncActiveIssues(activeCodes, now);
              if (activeMetas.length > 0) {
                const primaryMeta = activeMetas[0];
                speakCue(primaryMeta.cue, {
                  issueKey: primaryMeta.code,
                  priority: primaryMeta.priority,
                  nowMs: now,
                });
              }

              if (activeSource === 'video') {
                getTimelineRecorder().record(
                  videoTimeSec,
                  activeMetas.map((meta) => ({
                    code: meta.code,
                    joint: meta.joint,
                    issue: meta.issue,
                    severity: meta.severity,
                    cue: meta.cue,
                  }))
                );
              } else if (activeMetas.length > 0) {
                const timestampSec = elapsedMs / 1000;
                let changed = false;
                for (const meta of activeMetas) {
                  const lastLoggedAt = lastMistakeLoggedAtRef.current.get(meta.code);
                  if (
                    lastLoggedAt === undefined ||
                    now - lastLoggedAt >= MISTAKE_FEED_REPEAT_GUARD_MS
                  ) {
                    lastMistakeLoggedAtRef.current.set(meta.code, now);
                    mistakeSeqRef.current += 1;
                    mistakeFeedRef.current.push({
                      id: `${meta.code}-${mistakeSeqRef.current}`,
                      timestampSec,
                      joint: meta.joint,
                      issue: meta.issue,
                      cue: meta.cue,
                      severity: meta.severity,
                      code: meta.code,
                    });
                    changed = true;
                  }
                }
                if (changed && mistakeFeedRef.current.length > MISTAKE_FEED_MAX_ITEMS) {
                  mistakeFeedRef.current = mistakeFeedRef.current.slice(-MISTAKE_FEED_MAX_ITEMS);
                }
              }

              // Commit React state at most every 250ms, or immediately on form status transitions.
              const statusChanged = nextFormStatus !== lastFormStatusRef.current;
              if (statusChanged || now - lastUiCommitRef.current >= UI_TELEMETRY_INTERVAL_MS) {
                lastFormStatusRef.current = nextFormStatus;
                lastUiCommitRef.current = now;
                setSnapshot(snap);
                setFormStatus(nextFormStatus);
                setSessionElapsedS(Math.floor(elapsedMs / 1000));
                if (activeSource === 'video') {
                  setTimelineEvents(getTimelineRecorder().getEvents(true));
                  setVideoCurrentTimeSec(video ? video.currentTime : videoTimeSec);
                } else {
                  setMistakeFeed([...mistakeFeedRef.current]);
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [getTimelineRecorder, persistWorkoutSummary, resolvedId, speakCue, stopSpeaking, syncActiveIssues]
  );

  const handleVideoTimeUpdate = useCallback(() => {
    if (videoRef.current) {
      setVideoCurrentTimeSec(videoRef.current.currentTime);
    }
  }, []);

  const handleSeekToTime = useCallback((timeSec: number) => {
    const safeTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
    if (videoRef.current) {
      videoRef.current.currentTime = safeTime;
    }
    setVideoCurrentTimeSec(safeTime);
  }, []);

  const handleSummaryVideoTimeUpdate = useCallback(() => {
    if (summaryVideoRef.current) {
      setVideoCurrentTimeSec(summaryVideoRef.current.currentTime);
    }
  }, []);

  const handleSummarySeekToTime = useCallback((timeSec: number) => {
    const safeTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
    if (summaryVideoRef.current) {
      summaryVideoRef.current.currentTime = safeTime;
    }
    setVideoCurrentTimeSec(safeTime);
  }, []);

  const handleBackendVideoTimeUpdate = useCallback(() => {
    if (backendVideoRef.current) {
      setBackendVideoTimeSec(backendVideoRef.current.currentTime);
    }
  }, []);

  const handleBackendSeekToTime = useCallback((timeSec: number) => {
    const safeTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
    if (backendVideoRef.current) {
      backendVideoRef.current.currentTime = safeTime;
    }
    setBackendVideoTimeSec(safeTime);
  }, []);

  const handleTogglePause = () => {
    const next = !isPaused;
    pausedRef.current = next;
    setIsPaused(next);
    if (next) {
      stopSpeaking();
      if (source === 'video' && videoRef.current) {
        videoRef.current.pause();
      }
    } else if (source === 'video' && videoRef.current && !videoRef.current.ended) {
      void videoRef.current.play().catch(() => {
        // Ignore autoplay rejection
      });
    }
  };

  const startWebcamAnalysis = async () => {
    compressionAbortRef.current?.abort();
    compressionAbortRef.current = null;
    clearReviewVideoUrl();
    setCompressingFileMeta(null);
    setCompressionResult(null);
    setCameraError(null);
    setErrorContext('camera');
    setIsAnalyzingVideo(false);
    setSource('webcam');
    setStage('initializing');
    beginController();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      startWebcamRecorder(stream);

      const engine = new MediaPipePoseEngine();
      engine.setSourceType('mediapipe-webcam');
      await engine.initialize({ modelComplexity: 'lite', delegate: 'GPU' });
      engineRef.current = engine;

      setStage('active');
      requestAnimationFrame(async () => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          try {
            await videoRef.current.play();
          } catch {
            // Autoplay blocked fallback
          }
        }
        runAnalysisLoop('webcam');
      });
    } catch (err) {
      stopMediaAndLoop();
      const message =
        err instanceof Error
          ? err.message
          : 'Could not access the camera. Check browser permissions and try again.';
      setErrorContext('camera');
      setCameraError(message);
      setStage('setup');
    }
  };

  const handleCancelCompression = () => {
    compressionAbortRef.current?.abort();
  };

  const handleDownloadCompressedVideo = () => {
    if (!compressionResult) return;
    const downloadUrl = URL.createObjectURL(compressionResult.file);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = compressionResult.file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      URL.revokeObjectURL(downloadUrl);
    }, 1000);
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input immediately so selecting the same clip again always triggers onChange.
    e.target.value = '';
    if (!file) return;

    compressionAbortRef.current?.abort();
    compressionAbortRef.current = null;
    clearReviewVideoUrl();
    setCameraError(null);
    setErrorContext('video');
    setCompressionResult(null);
    setIsAnalyzingVideo(false);
    setSource('video');

    let fileToAnalyze = file;

    if (optimizeVideo) {
      const abortController = new AbortController();
      compressionAbortRef.current = abortController;
      setCompressingFileMeta({ name: file.name, size: file.size });
      setCompressionProgress(0);
      setCompressionProcessedSec(null);
      setStage('compressing');

      try {
        const result = await compressWorkoutVideo(file, {
          signal: abortController.signal,
          onProgress: (progress, processedTimeSec) => {
            setCompressionProgress(Math.round(progress * 100));
            if (processedTimeSec !== undefined) {
              setCompressionProcessedSec(processedTimeSec);
            }
          },
        });
        setCompressionResult(result);
        fileToAnalyze = result.file;
      } catch (err) {
        if (err instanceof VideoCompressionError && err.code === 'CANCELED') {
          setErrorContext('canceled');
          setCameraError(err.message);
        } else {
          setErrorContext('video');
          setCameraError(
            err instanceof Error ? err.message : 'Unable to compress the selected video file.'
          );
        }
        setStage('setup');
        return;
      } finally {
        if (compressionAbortRef.current === abortController) {
          compressionAbortRef.current = null;
        }
        setCompressingFileMeta(null);
      }
    }

    setStage('initializing');
    beginController();

    try {
      sessionVideoBlobRef.current = fileToAnalyze;
      const url = URL.createObjectURL(fileToAnalyze);
      videoUrlRef.current = url;

      const engine = new MediaPipePoseEngine();
      engine.setSourceType('mediapipe-video');
      await engine.initialize({ modelComplexity: 'lite', delegate: 'GPU' });
      engineRef.current = engine;

      setIsAnalyzingVideo(true);
      setStage('active');
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.src = url;
          videoRef.current.loop = false;
          try {
            await videoRef.current.play();
          } catch {
            // Ignore autoplay warning
          }
        }
        runAnalysisLoop('video');
      });
    } catch (err) {
      setIsAnalyzingVideo(false);
      stopMediaAndLoop();
      setErrorContext('video');
      setCameraError(
        err instanceof Error ? err.message : 'Unable to initialize MediaPipe for local video.'
      );
      setStage('setup');
    }
  };

  const startSimulatedPreview = () => {
    compressionAbortRef.current?.abort();
    compressionAbortRef.current = null;
    clearReviewVideoUrl();
    setCompressingFileMeta(null);
    setCompressionResult(null);
    setCameraError(null);
    setIsAnalyzingVideo(false);
    setSource('simulated');
    beginController();
    setStage('active');
    runAnalysisLoop('simulated');
  };

  const handleEndSession = () => {
    stopSpeaking();
    const isVideoSession = source === 'video';
    const isWebcamSession = source === 'webcam';
    const finalizedEvents = isVideoSession ? getTimelineRecorder().finalize() : undefined;
    const built = controllerRef.current?.buildSummary();
    if (built && finalizedEvents !== undefined) {
      built.timelineEvents = finalizedEvents;
    }

    if (isVideoSession && videoUrlRef.current) {
      if (reviewVideoUrlRef.current && reviewVideoUrlRef.current !== videoUrlRef.current) {
        URL.revokeObjectURL(reviewVideoUrlRef.current);
      }
      reviewVideoUrlRef.current = videoUrlRef.current;
      setReviewVideoUrl(videoUrlRef.current);
    }

    const finalizeAndEvaluate = async () => {
      if (isWebcamSession) {
        await stopWebcamRecorder();
      }
      stopMediaAndLoop({ preserveVideoUrl: isVideoSession });
      setIsAnalyzingVideo(false);
      setVideoCurrentTimeSec(0);
      if (finalizedEvents !== undefined) {
        setTimelineEvents(finalizedEvents);
      }
      if (built) {
        built.source = isVideoSession ? 'upload' : 'live';
        setSummary(built);
        persistWorkoutSummary(built, isVideoSession ? 'upload' : 'live');
        void evaluatePersonalBest(built);
      }
      setStage('summary');
    };

    void finalizeAndEvaluate();
  };

  const handleSavePBClip = useCallback(
    async (onProgress: (pct: number) => void): Promise<PBClipUploadResult> => {
      const blob = sessionVideoBlobRef.current;
      if (!pbAuthUserId) {
        throw new Error('Sign in to save benchmark clips to cloud storage.');
      }
      if (!blob) {
        throw new Error('No video clip available for this session.');
      }
      const uploadResult = await uploadPBClip(
        pbAuthUserId,
        resolvedId,
        blob,
        pbPreviousClipPath,
        onProgress
      );
      await upsertPersonalBest(
        resolvedId,
        pbNewScore,
        summary?.avgJointAngles ?? {},
        uploadResult.storagePath
      );
      setPbPreviousClipPath(uploadResult.storagePath);
      return uploadResult;
    },
    [pbAuthUserId, pbNewScore, pbPreviousClipPath, resolvedId, summary?.avgJointAngles]
  );

  const formScore = snapshot?.result.formScore ?? null;
  const band = classifyFormScore(formScore);
  const conf = classifyConfidence(snapshot?.result.confidence ?? 0);
  const jointAngles = buildJointAngleReadouts(
    snapshot?.result.metrics ?? {},
    snapshot?.result.angleLabels ?? []
  );

  const activeMetasForUi = snapshot ? extractActiveCoachingMetas(snapshot) : [];
  const primaryActiveMeta = activeMetasForUi[0] ?? null;
  const liveCueText =
    primaryActiveMeta?.cue ??
    snapshot?.activeFeedback[0]?.message ??
    (snapshot?.result.isLowConfidence
      ? snapshot.result.confidenceMessage ?? 'Camera position needs adjustment.'
      : 'Align your body in frame to begin scoring.');
  const liveCueJoint = primaryActiveMeta?.joint ?? null;
  const liveCueSeverity: FormStatus = primaryActiveMeta
    ? primaryActiveMeta.severity
    : snapshot?.result.isLowConfidence
      ? 'warning'
      : formStatus;

  const isScrubbingOrReplayingVideo =
    source === 'video' &&
    (!isAnalyzingVideo ||
      isPaused ||
      videoCurrentTimeSec < maxAnalyzedVideoSecRef.current - 0.15);
  const activeTimelineEvent =
    source === 'video'
      ? getPrimaryActiveTimelineEvent(timelineEvents, videoCurrentTimeSec)
      : null;

  const panelFormStatus: FormStatus = activeTimelineEvent
    ? activeTimelineEvent.severity
    : isScrubbingOrReplayingVideo
      ? 'good'
      : formStatus;
  const panelCueText = activeTimelineEvent
    ? activeTimelineEvent.cue
    : isScrubbingOrReplayingVideo
      ? 'Good form — no active issue at this timestamp.'
      : liveCueText;
  const panelCueSeverity: FormStatus = activeTimelineEvent
    ? activeTimelineEvent.severity
    : isScrubbingOrReplayingVideo
      ? 'good'
      : liveCueSeverity;
  const panelCueJoint: string | null = activeTimelineEvent
    ? activeTimelineEvent.joint
    : isScrubbingOrReplayingVideo
      ? null
      : liveCueJoint;

  const summaryTimelineEvents = summary?.timelineEvents ?? timelineEvents;
  const summaryActiveEvent = getPrimaryActiveTimelineEvent(
    summaryTimelineEvents,
    videoCurrentTimeSec
  );
  const summaryBand = classifyFormScore(summary?.averageFormScore ?? null);

  const backendActiveEvent = backendReview
    ? getPrimaryActiveTimelineEvent(backendReview.timelineEvents, backendVideoTimeSec)
    : null;
  const backendBand = classifyFormScore(backendReview?.averageScore ?? null);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const renderCompressionBadge = (allowDismiss = false) => {
    if (!compressionResult) return null;
    const isOriginal = compressionResult.method === 'original';
    const isWebm = compressionResult.file.type.toLowerCase().includes('webm');
    const methodLabel =
      compressionResult.method === 'webcodecs-mediabunny' ? 'WebCodecs' : 'MediaRecorder';
    const downloadLabel = isOriginal
      ? 'Download Video'
      : isWebm
        ? 'Download Compressed WebM'
        : 'Download Compressed MP4';

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-900 dark:text-cyan-100">
        <div className="flex items-start gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-cyan-600 dark:text-[#4cc9f0]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-mono-tabular font-medium">
              {isOriginal ? (
                <>
                  {formatBytes(compressionResult.originalBytes)} (original kept · already optimal)
                </>
              ) : (
                <>
                  {formatBytes(compressionResult.originalBytes)} →{' '}
                  {formatBytes(compressionResult.compressedBytes)} (
                  {compressionResult.savedPercent}% smaller)
                </>
              )}
              <span className="mx-1.5 text-cyan-700/60 dark:text-cyan-300/60" aria-hidden="true">
                ·
              </span>
              {compressionResult.width}×{compressionResult.height}
              {!isOriginal && (
                <>
                  <span className="mx-1.5 text-cyan-700/60 dark:text-cyan-300/60" aria-hidden="true">
                    ·
                  </span>
                  {methodLabel}
                </>
              )}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-cyan-800/80 dark:text-cyan-200/75">
              {compressionResult.file.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCompressedVideo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090d16] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors hover:border-cyan-500/60 dark:hover:border-[#4cc9f0]/60 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {downloadLabel}
          </button>
          {allowDismiss && (
            <button
              type="button"
              onClick={() => setCompressionResult(null)}
              aria-label="Dismiss video optimization summary"
              className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppShell title={`${def.name} Analysis`}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/workouts"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to workouts
          </Link>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {def.cameraAngleLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {def.mode === 'hold' ? 'Static hold mode' : 'Rep counting mode'}
          </p>
        </div>

        {/* OPTIONAL SAVED WORKOUT REVIEW (?workoutId=<id>) */}
        {stage === 'setup' && backendReview && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-cyan-600 dark:text-[#4cc9f0]">
                  Saved Workout Review · #{backendReview.workoutId}
                </p>
                <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white capitalize">
                  {backendReview.exerciseLabel || def.name} Timeline Sync
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.delete('workoutId');
                  navigate({ search: nextParams.toString() ? `?${nextParams.toString()}` : '' }, { replace: true });
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 transition-colors"
              >
                Dismiss review
              </button>
            </div>

            {backendReview.loading ? (
              <div className="py-8 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
                Loading workout timeline…
              </div>
            ) : backendReview.error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{backendReview.error}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                <div className="lg:col-span-2 relative aspect-[4/3] lg:aspect-auto lg:min-h-[380px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14] flex items-center justify-center">
                  {backendReview.videoUrl ? (
                    <video
                      ref={backendVideoRef}
                      src={backendReview.videoUrl}
                      controls
                      playsInline
                      onTimeUpdate={handleBackendVideoTimeUpdate}
                      onSeeked={handleBackendVideoTimeUpdate}
                      onPause={() => {
                        voiceCoachRef.current.stopSpeaking();
                      }}
                      className="h-full w-full object-contain bg-[#070b14]"
                    />
                  ) : (
                    <div className="px-6 text-center text-xs text-slate-400">
                      No playback video is attached to this saved workout.
                    </div>
                  )}
                </div>

                <LiveFeedbackPanel
                  className="lg:col-span-1"
                  mode="video-sync"
                  formStatus={backendActiveEvent ? backendActiveEvent.severity : 'good'}
                  formScore={backendReview.averageScore}
                  formScoreLabel={
                    backendReview.averageScore !== null ? backendBand.label : 'Form score unavailable'
                  }
                  formScoreColorClass={backendBand.colorClass}
                  metricMode={def.mode}
                  repCount={backendReview.repCount}
                  holdDurationMs={0}
                  confidenceLabel="Recorded"
                  confidencePercent={100}
                  jointAngles={[]}
                  activeCueText={
                    backendActiveEvent
                      ? backendActiveEvent.cue
                      : backendReview.timelineEvents.length > 0
                        ? 'Good form — no active issue at this timestamp.'
                        : 'No timed form issues recorded for this workout.'
                  }
                  activeCueSeverity={backendActiveEvent ? backendActiveEvent.severity : 'good'}
                  activeCueJoint={backendActiveEvent ? backendActiveEvent.joint : null}
                  isVoiceMuted={isVoiceMuted}
                  isVoiceSupported={isVoiceSupported}
                  onToggleVoiceMute={toggleVoiceMute}
                  timelineEvents={backendReview.timelineEvents}
                  currentTimeSec={backendVideoTimeSec}
                  onSeekToTime={handleBackendSeekToTime}
                />
              </div>
            )}
          </div>
        )}

        {/* SETUP VIEW */}
        {stage === 'setup' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                  Camera Position Guidance
                </p>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
                  Position your camera for {def.name}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {def.cameraGuidance}
                </p>

                <ul className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                  {def.instructions.slice(0, 3).map((step, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="font-mono-tabular text-cyan-600 dark:text-cyan-400 font-semibold">
                        0{i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>

                {def.limitations.length > 0 && (
                  <div className="mt-5 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                    {def.limitations[0]}
                  </div>
                )}

                {cameraError && (
                  <div
                    role="alert"
                    className={`mt-5 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                      errorContext === 'canceled'
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-200'
                        : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-200'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">
                        {errorContext === 'canceled'
                          ? 'Compression canceled'
                          : errorContext === 'video'
                            ? 'Video could not be processed'
                            : 'Camera unavailable'}
                      </p>
                      <p className="mt-0.5">{cameraError}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-7 space-y-4">
                <div className="flex flex-wrap gap-3">
                  <InteractiveButton
                    onClick={startWebcamAnalysis}
                    className="px-6 py-3 text-sm flex-1 sm:flex-initial"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Start Live Camera
                  </InteractiveButton>
                  <InteractiveButton
                    variant="secondary"
                    onClick={startSimulatedPreview}
                    className="px-5 py-3 text-sm flex-1 sm:flex-initial"
                  >
                    Try Pose Preview
                  </InteractiveButton>
                </div>

                <div className="space-y-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090d16]/70 p-3.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={VIDEO_FILE_ACCEPT_ATTR}
                    className="hidden"
                    onChange={handleVideoFileUpload}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-cyan-600 dark:hover:text-[#4cc9f0] transition-colors"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Analyze a local video file instead (stays on device)
                    </button>

                    <label className="inline-flex items-start gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={optimizeVideo}
                        onChange={(ev) => setOptimizeVideo(ev.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-400 dark:border-slate-600 accent-[#4cc9f0]"
                      />
                      <span className="text-[11px] leading-snug">
                        <span className="block font-medium text-slate-800 dark:text-slate-200">
                          Optimize / Compress video (540p H.264, no audio)
                        </span>
                        <span className="block text-slate-500 dark:text-slate-400">
                          Hardware-accelerated on device · max 60s · keeps original if already smaller
                        </span>
                      </span>
                    </label>
                  </div>

                  {compressionResult && renderCompressionBadge(true)}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6 space-y-5">
              <div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  On-Device Privacy
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Your live camera analysis runs on your device in this version. Video is not
                  uploaded for form analysis. Only structured scores, rep counts, and feedback
                  summaries are stored.
                </p>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Transparent Scoring Breakdown
                </h3>
                <div className="mt-3 space-y-2.5">
                  {def.scoringWeights.map((w) => (
                    <div key={w.key} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">{w.label}</span>
                      <span className="font-mono-tabular text-slate-900 dark:text-slate-200">
                        {w.weight}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {resolvedId === 'deadlift' && (
                <button
                  type="button"
                  onClick={() => openUnavailable('barbellTracking')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-500/40"
                >
                  Why is bar path analysis unavailable?
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* COMPRESSING VIEW */}
        {stage === 'compressing' && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-8 sm:p-10 text-center space-y-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-600 dark:text-[#4cc9f0]">
              <Film className="h-6 w-6" aria-hidden="true" />
            </div>

            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Optimizing video on device…
              </h2>
              {compressingFileMeta && (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                  {compressingFileMeta.name} · {formatBytes(compressingFileMeta.size)} → 540p H.264 · no audio
                </p>
              )}
            </div>

            <div className="space-y-2 text-left">
              <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                <span>
                  {compressionProcessedSec !== null
                    ? `${compressionProcessedSec.toFixed(1)}s processed`
                    : 'Preparing encoder…'}
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {compressionProgress}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Video compression progress"
                aria-valuenow={compressionProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              >
                <div
                  className="h-full rounded-full bg-cyan-500 dark:bg-[#4cc9f0] transition-[width] duration-150 motion-reduce:transition-none"
                  style={{ width: `${compressionProgress}%` }}
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={handleCancelCompression}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090d16] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-300"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* INITIALIZING VIEW */}
        {stage === 'initializing' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-12 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
            <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Initializing MediaPipe Pose Landmarker…
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Loading lightweight on-device pose model (GPU with CPU fallback).
            </p>
          </div>
        )}

        {/* ACTIVE ANALYSIS VIEW */}
        {stage === 'active' && (
          <div className="space-y-4">
            {source === 'video' && compressionResult && renderCompressionBadge(false)}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
              {/* Camera / Uploaded Video / Simulated Preview + Skeleton Canvas */}
              <div
                ref={containerRef}
                className="lg:col-span-2 relative aspect-[4/3] lg:aspect-auto lg:min-h-[460px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14]"
              >
                {source === 'video' ? (
                  <video
                    ref={videoRef}
                    controls
                    playsInline
                    muted
                    onTimeUpdate={handleVideoTimeUpdate}
                    onSeeked={handleVideoTimeUpdate}
                    onPause={() => {
                      voiceCoachRef.current.stopSpeaking();
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : source === 'webcam' ? (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover scale-x-[-1]"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#0a1222] via-[#070b14] to-[#11192e] flex items-end justify-between p-4">
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      Simulated pose preview · {simMode}
                    </span>
                    <div className="relative z-10 flex items-center gap-1 rounded-lg bg-slate-900/90 border border-slate-700 p-1">
                      {(['good', 'poor', 'low-confidence'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSimMode(m)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            simMode === m
                              ? 'bg-cyan-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {m === 'low-confidence' ? 'Low conf' : m.charAt(0).toUpperCase() + m.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <PoseSkeletonCanvas
                  ref={poseCanvasRef}
                  landmarks={[]}
                  jointStatuses={{}}
                  angleLabels={[]}
                  showAngleLabels={store.preferences.showAngleLabels}
                  isLowConfidence={snapshot?.result.isLowConfidence ?? false}
                  width={canvasSize.width}
                  height={canvasSize.height}
                  mirrored={source === 'webcam'}
                />

                {/* Top corner non-intrusive session timer & phase HUD (never blocks video controls) */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="rounded-lg bg-slate-950/80 px-3 py-1.5 font-mono-tabular text-xs text-slate-100 border border-slate-700/60">
                    {formatTime(sessionElapsedS)}
                    <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
                    <span>
                      {isPaused
                        ? 'Paused'
                        : source === 'video' && isAnalyzingVideo
                          ? 'Analyzing'
                          : snapshot?.result.repPhase ?? 'READY'}
                    </span>
                  </div>
                  {snapshot?.result.isLowConfidence && (
                    <div className="rounded-lg bg-rose-950/90 border border-rose-500/50 px-3 py-1.5 text-xs font-medium text-rose-200">
                      Low confidence
                    </div>
                  )}
                </div>
              </div>

              {/* Right Live Coaching / Synchronized Timeline Sidebar */}
              <LiveFeedbackPanel
                className="lg:col-span-1"
                mode={source === 'video' ? 'video-sync' : 'live'}
                formStatus={panelFormStatus}
                formScore={formScore}
                formScoreLabel={formScore !== null ? band.label : 'Form score unavailable'}
                formScoreColorClass={band.colorClass}
                metricMode={def.mode}
                repCount={snapshot?.result.totalReps ?? 0}
                holdDurationMs={snapshot?.result.holdDurationMs ?? 0}
                recommendedTarget={def.recommendedTarget}
                confidenceLabel={conf.label}
                confidencePercent={conf.percent}
                jointAngles={jointAngles}
                activeCueText={panelCueText}
                activeCueSeverity={panelCueSeverity}
                activeCueJoint={panelCueJoint}
                isVoiceMuted={isVoiceMuted}
                isVoiceSupported={isVoiceSupported}
                onToggleVoiceMute={toggleVoiceMute}
                mistakeFeed={source === 'video' ? undefined : mistakeFeed}
                timelineEvents={source === 'video' ? timelineEvents : undefined}
                currentTimeSec={source === 'video' ? videoCurrentTimeSec : undefined}
                onSeekToTime={source === 'video' ? handleSeekToTime : undefined}
                footerControls={
                  <>
                    <InteractiveButton
                      variant="secondary"
                      onClick={handleTogglePause}
                      className="flex-1 py-3 text-sm"
                    >
                      {isPaused ? (
                        <>
                          <Play className="h-4 w-4" aria-hidden="true" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-4 w-4" aria-hidden="true" />
                          Pause
                        </>
                      )}
                    </InteractiveButton>
                    <InteractiveButton
                      onClick={handleEndSession}
                      className="flex-1 py-3 text-sm"
                    >
                      <Square className="h-4 w-4" aria-hidden="true" />
                      End Session
                    </InteractiveButton>
                  </>
                }
              />
            </div>

            {snapshot?.result.limitationsActive && snapshot.result.limitationsActive.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-300/90">
                Note: {snapshot.result.limitationsActive[0]}
              </p>
            )}
          </div>
        )}

        {/* SESSION SUMMARY VIEW */}
        {stage === 'summary' && summary && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-7 sm:p-9 ${
              reviewVideoUrl ? 'max-w-6xl' : 'max-w-3xl'
            }`}
          >
            <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span className="text-sm font-medium">Session saved to local history</span>
            </div>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              {def.name} Session Complete
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {new Date(summary.completedAt).toLocaleString()} · Duration{' '}
              {formatTime(Math.round(summary.durationMs / 1000))}
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {def.mode === 'hold' ? 'Hold Duration' : 'Completed Reps'}
                </p>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                  {def.mode === 'hold'
                    ? `${Math.round(summary.holdDurationMs / 1000)}s`
                    : summary.completedReps}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Average Form</p>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                  {summary.averageFormScore ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Best Rep</p>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                  {summary.bestRepScore ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Avg Confidence</p>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                  {Math.round(summary.averageConfidence * 100)}%
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Main focus</p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                {summary.dominantFeedback}
              </p>
              {summary.lowConfidenceFrames > 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {summary.lowConfidenceFrames} low-confidence frame(s) were excluded from scoring.
                </p>
              )}
            </div>

            {source === 'video' && compressionResult && (
              <div className="mt-5">{renderCompressionBadge(false)}</div>
            )}

            {reviewVideoUrl && (
              <div className="mt-6 space-y-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Video Feedback Review
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Scrub the clip or click any timestamped form event to jump straight to that moment.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                  <div className="lg:col-span-2 relative aspect-[4/3] lg:aspect-auto lg:min-h-[380px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14]">
                    <video
                      ref={summaryVideoRef}
                      src={reviewVideoUrl}
                      controls
                      playsInline
                      onTimeUpdate={handleSummaryVideoTimeUpdate}
                      onSeeked={handleSummaryVideoTimeUpdate}
                      onPause={() => {
                        voiceCoachRef.current.stopSpeaking();
                      }}
                      className="h-full w-full object-contain bg-[#070b14]"
                    />
                  </div>

                  <LiveFeedbackPanel
                    className="lg:col-span-1"
                    mode="video-sync"
                    formStatus={summaryActiveEvent ? summaryActiveEvent.severity : 'good'}
                    formScore={summary.averageFormScore}
                    formScoreLabel={
                      summary.averageFormScore !== null
                        ? summaryBand.label
                        : 'Form score unavailable'
                    }
                    formScoreColorClass={summaryBand.colorClass}
                    metricMode={def.mode}
                    repCount={summary.completedReps}
                    holdDurationMs={summary.holdDurationMs}
                    recommendedTarget={def.recommendedTarget}
                    confidenceLabel={classifyConfidence(summary.averageConfidence).label}
                    confidencePercent={classifyConfidence(summary.averageConfidence).percent}
                    jointAngles={[]}
                    activeCueText={
                      summaryActiveEvent
                        ? summaryActiveEvent.cue
                        : summaryTimelineEvents.length > 0
                          ? 'Good form — no active issue at this timestamp.'
                          : 'No timed form issues recorded for this video.'
                    }
                    activeCueSeverity={summaryActiveEvent ? summaryActiveEvent.severity : 'good'}
                    activeCueJoint={summaryActiveEvent ? summaryActiveEvent.joint : null}
                    isVoiceMuted={isVoiceMuted}
                    isVoiceSupported={isVoiceSupported}
                    onToggleVoiceMute={toggleVoiceMute}
                    timelineEvents={summaryTimelineEvents}
                    currentTimeSec={videoCurrentTimeSec}
                    onSeekToTime={handleSummarySeekToTime}
                  />
                </div>
              </div>
            )}

            {compareBest && summary.averageFormScore !== null && (
              <div className="mt-6">
                <CompareWithBest
                  exerciseName={def.name}
                  todayScore={summary.averageFormScore}
                  todayAngles={summary.avgJointAngles ?? {}}
                  todayVideoUrl={reviewVideoUrl}
                  todayDominantFeedback={summary.dominantFeedback}
                  personalBest={compareBest}
                />
              </div>
            )}

            <div className="mt-6">
              <AICoachCard
                exerciseType={summary.exerciseId}
                exerciseName={def.name}
                todayScore={summary.averageFormScore ?? 0}
                todayReps={summary.completedReps}
                todayErrors={summary.errorBreakdown ?? []}
                todayAngles={summary.avgJointAngles ?? {}}
              />
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/progress')}
                className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
              >
                View Progress Charts
              </button>
              <button
                type="button"
                onClick={() => setStage('setup')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-cyan-500/40"
              >
                Start Another Set
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-cyan-500/40"
              >
                Return to Dashboard
              </button>
            </div>
          </motion.div>
        )}

        <PersonalBestModal
          isOpen={pbModalOpen}
          exerciseName={def.name}
          newScore={pbNewScore}
          previousScore={pbPreviousScore}
          isAuthenticated={Boolean(pbAuthUserId)}
          hasClip={pbHasClip}
          onSaveClip={handleSavePBClip}
          onClose={() => setPbModalOpen(false)}
        />
      </div>
    </AppShell>
  );
};
