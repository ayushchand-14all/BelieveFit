import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
import { PoseSkeletonCanvas } from '../components/exercise-analysis/PoseSkeletonCanvas';
import { InteractiveButton } from '../components/ui/InteractiveButton';
import { useBelieveFit } from '../context/BelieveFitContext';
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

type AnalysisStage = 'setup' | 'compressing' | 'initializing' | 'active' | 'summary';
type InputSource = 'webcam' | 'video' | 'simulated';
type ErrorContext = 'camera' | 'video' | 'canceled';

export const ExerciseAnalysisPage: React.FC = () => {
  const { exerciseId } = useParams<{ exerciseId: string }>();
  const navigate = useNavigate();
  const { store, saveCompletedSession, openUnavailable } = useBelieveFit();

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
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 480 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const engineRef = useRef<MediaPipePoseEngine | null>(null);
  const controllerRef = useRef<ExerciseAnalysisController | null>(null);
  const rafRef = useRef<number | null>(null);
  const startWallRef = useRef<number>(0);
  const lastUiCommitRef = useRef<number>(0);
  const pausedRef = useRef(false);
  const simModeRef = useRef<SyntheticPoseMode>('good');
  const videoUrlRef = useRef<string | null>(null);
  const compressionAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    simModeRef.current = simMode;
  }, [simMode]);

  const stopMediaAndLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    if (engineRef.current) {
      engineRef.current.dispose();
      engineRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      compressionAbortRef.current?.abort();
      compressionAbortRef.current = null;
      stopMediaAndLoop();
    };
  }, [stopMediaAndLoop]);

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
    startWallRef.current = performance.now();
    lastUiCommitRef.current = 0;
    setIsPaused(false);
    setSummary(null);
    setSnapshot(null);
    setSessionElapsedS(0);
  }, [resolvedId, store.preferences.smoothingAlpha, store.preferences.smoothingMode]);

  const runAnalysisLoop = useCallback(
    (activeSource: InputSource) => {
      const tick = (now: number) => {
        if (!pausedRef.current && controllerRef.current) {
          const elapsedMs = now - startWallRef.current;

          if (activeSource === 'simulated') {
            const frame = generateSyntheticPoseFrame(resolvedId, elapsedMs, simModeRef.current);
            const snap = controllerRef.current.processPoseFrame(frame);
            if (now - lastUiCommitRef.current >= 100) {
              setSnapshot(snap);
              setSessionElapsedS(Math.floor(elapsedMs / 1000));
              lastUiCommitRef.current = now;
            }
          } else {
            const video = videoRef.current;
            const engine = engineRef.current;
            if (video && engine && video.readyState >= 2 && !video.ended) {
              const frame = engine.processFrame(video, now);
              if (frame) {
                const snap = controllerRef.current.processPoseFrame(frame);
                if (now - lastUiCommitRef.current >= 110) {
                  setSnapshot(snap);
                  setSessionElapsedS(Math.floor(elapsedMs / 1000));
                  lastUiCommitRef.current = now;
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [resolvedId]
  );

  const startWebcamAnalysis = async () => {
    compressionAbortRef.current?.abort();
    compressionAbortRef.current = null;
    setCompressingFileMeta(null);
    setCompressionResult(null);
    setCameraError(null);
    setErrorContext('camera');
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
    setCameraError(null);
    setErrorContext('video');
    setCompressionResult(null);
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
      const url = URL.createObjectURL(fileToAnalyze);
      videoUrlRef.current = url;

      const engine = new MediaPipePoseEngine();
      engine.setSourceType('mediapipe-video');
      await engine.initialize({ modelComplexity: 'lite', delegate: 'GPU' });
      engineRef.current = engine;

      setStage('active');
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.src = url;
          videoRef.current.loop = true;
          try {
            await videoRef.current.play();
          } catch {
            // Ignore autoplay warning
          }
        }
        runAnalysisLoop('video');
      });
    } catch (err) {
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
    setCompressingFileMeta(null);
    setCompressionResult(null);
    setCameraError(null);
    setSource('simulated');
    beginController();
    setStage('active');
    runAnalysisLoop('simulated');
  };

  const handleEndSession = () => {
    const built = controllerRef.current?.buildSummary();
    stopMediaAndLoop();
    if (built) {
      setSummary(built);
      saveCompletedSession(built);
    }
    setStage('summary');
  };

  const formScore = snapshot?.result.formScore ?? null;
  const band = classifyFormScore(formScore);
  const conf = classifyConfidence(snapshot?.result.confidence ?? 0);
  const primaryFeedback =
    snapshot?.activeFeedback[0]?.message ??
    (snapshot?.result.isLowConfidence
      ? snapshot.result.confidenceMessage ?? 'Camera position needs adjustment.'
      : 'Align your body in frame to begin scoring.');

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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Camera / Skeleton Canvas */}
              <div
                ref={containerRef}
                className="lg:col-span-8 relative aspect-[4/3] lg:aspect-auto lg:min-h-[460px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14]"
              >
                {source !== 'simulated' ? (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${source === 'webcam' ? 'scale-x-[-1]' : ''}`}
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#0a1222] via-[#070b14] to-[#11192e] flex items-end justify-between p-4">
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      Simulated pose preview · {simMode}
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 border border-slate-700 p-1">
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
                  landmarks={snapshot?.smoothedLandmarks ?? []}
                  jointStatuses={snapshot?.result.jointStatuses ?? {}}
                  angleLabels={snapshot?.result.angleLabels ?? []}
                  showAngleLabels={store.preferences.showAngleLabels}
                  isLowConfidence={snapshot?.result.isLowConfidence ?? false}
                  width={canvasSize.width}
                  height={canvasSize.height}
                  mirrored={source === 'webcam'}
                />

                {/* Top corner non-intrusive session timer & phase */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="rounded-lg bg-slate-950/80 px-3 py-1.5 font-mono-tabular text-xs text-slate-100 border border-slate-700/60">
                    {formatTime(sessionElapsedS)}
                    <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
                    <span>{isPaused ? 'Paused' : snapshot?.result.repPhase ?? 'READY'}</span>
                  </div>
                  {snapshot?.result.isLowConfidence && (
                    <div className="rounded-lg bg-rose-950/90 border border-rose-500/50 px-3 py-1.5 text-xs font-medium text-rose-200">
                      Low confidence
                    </div>
                  )}
                </div>
              </div>

              {/* Right Telemetry Panel */}
              <div className="lg:col-span-4 flex flex-col gap-4 justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-5 sm:p-6">
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Form Score</p>
                      <p
                        data-testid="live-form-score"
                        className="mt-1 font-mono-tabular text-4xl font-semibold text-slate-900 dark:text-white"
                      >
                        {formScore !== null ? formScore : '—'}
                      </p>
                      <p className={`mt-1 text-xs font-medium ${band.colorClass}`}>
                        {formScore !== null ? band.label : 'Form score unavailable'}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {def.mode === 'hold' ? 'Hold Time' : 'Reps'}
                      </p>
                      <p
                        key={def.mode === 'hold' ? 'hold' : `rep-${snapshot?.result.totalReps ?? 0}`}
                        data-testid="live-rep-count"
                        className={`mt-1 inline-block font-mono-tabular text-4xl font-semibold text-slate-900 dark:text-white ${
                          def.mode === 'reps' && (snapshot?.result.totalReps ?? 0) > 0
                            ? 'animate-bf-rep-pop'
                            : ''
                        }`}
                      >
                        {def.mode === 'hold'
                          ? `${((snapshot?.result.holdDurationMs ?? 0) / 1000).toFixed(1)}s`
                          : `${snapshot?.result.totalReps ?? 0}`}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Target {def.recommendedTarget}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4 flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Analysis Confidence
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                      {conf.label} · {conf.percent}%
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-100 dark:bg-slate-900/80 p-4">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Active Feedback
                    </p>
                    <p
                      data-testid="live-feedback"
                      className="mt-1 text-sm font-medium leading-snug text-slate-900 dark:text-slate-100"
                    >
                      {primaryFeedback}
                    </p>
                  </div>

                  {snapshot?.result.metrics && Object.keys(snapshot.result.metrics).length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {Object.entries(snapshot.result.metrics).map(([label, val]) => (
                        <div
                          key={label}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 text-center"
                        >
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {label}
                          </p>
                          <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-slate-900 dark:text-white">
                            {val}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex gap-3">
                  <InteractiveButton
                    variant="secondary"
                    onClick={() => setIsPaused((p) => !p)}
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
                </div>
              </div>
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
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-7 sm:p-9 max-w-3xl"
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
      </div>
    </AppShell>
  );
};
