import {
  buildCompressedFilename,
  calculateSavedPercent,
  calculateTargetDimensions,
  computeTargetBitrate,
  DEFAULT_MAX_FPS,
  resolveCompressionOptions,
  shouldKeepOriginalVideo,
  validateMaxOutputBytes,
  validateVideoDuration,
  validateVideoFileInput,
  VideoCompressionError,
  type CompressedVideoResult,
  type CompressWorkoutVideoOptions,
  type ProbedVideoMetadata,
  type ResolvedCompressionOptions,
} from './videoUploadHelpers';

export {
  ACCEPTED_VIDEO_EXTENSIONS,
  buildCompressedFilename,
  calculateSavedPercent,
  calculateTargetDimensions,
  computeTargetBitrate,
  DEFAULT_MAX_DURATION_SEC,
  DEFAULT_MAX_FPS,
  DEFAULT_MAX_INPUT_BYTES,
  DEFAULT_MAX_SHORT_EDGE,
  DEFAULT_STRIP_AUDIO,
  DEFAULT_TARGET_VIDEO_BITRATE,
  formatBytes,
  getFileExtension,
  isAcceptedVideoFile,
  resolveTargetFrameRate,
  shouldKeepOriginalVideo,
  toEvenDimension,
  validateMaxOutputBytes,
  validateVideoDuration,
  validateVideoFileInput,
  VIDEO_FILE_ACCEPT_ATTR,
  VideoCompressionError,
  type CompressedVideoResult,
  type CompressWorkoutVideoOptions,
  type TargetDimensions,
  type VideoCompressionErrorCode,
  type VideoCompressionMethod,
  type VideoFileLike,
} from './videoUploadHelpers';

const MEDIA_RECORDER_MIME_CANDIDATES: ReadonlyArray<{
  mimeType: string;
  extension: 'mp4' | 'webm';
}> = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
  { mimeType: 'video/mp4;codecs=h264', extension: 'mp4' },
  { mimeType: 'video/mp4', extension: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' },
];

const FATAL_ERROR_CODES = new Set([
  'CANCELED',
  'INVALID_TYPE',
  'FILE_TOO_LARGE',
  'DURATION_EXCEEDED',
  'OUTPUT_TOO_LARGE',
]);

function pickSupportedMediaRecorderMimeType(): {
  mimeType: string;
  extension: 'mp4' | 'webm';
} | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  for (const candidate of MEDIA_RECORDER_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return null;
}

function waitForVideoMetadata(video: HTMLVideoElement, signal?: AbortSignal): Promise<void> {
  if (video.readyState >= 1) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new VideoCompressionError('FAILED', 'Could not decode the selected video file.'));
    };
    const onAbort = () => {
      cleanup();
      reject(new VideoCompressionError('CANCELED', 'Video compression was canceled.'));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Fallback compressor using a detached `<video>` + `<canvas>` + `MediaRecorder` pipeline
 * for browsers or non-HTTPS contexts where WebCodecs AVC encoding is unavailable.
 */
async function compressWithMediaRecorderFallback(
  file: File,
  options: ResolvedCompressionOptions,
  startedAtMs: number,
  probed?: ProbedVideoMetadata
): Promise<CompressedVideoResult> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new VideoCompressionError(
      'UNSUPPORTED',
      'Client-side video compression is not supported in this browser.'
    );
  }

  const chosen = pickSupportedMediaRecorderMimeType();
  if (!chosen) {
    throw new VideoCompressionError(
      'UNSUPPORTED',
      'No supported MediaRecorder video codec is available for fallback compression.'
    );
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  let canvas: HTMLCanvasElement | null = null;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId: number | null = null;
  let removeAbortListener: (() => void) | undefined;

  try {
    await waitForVideoMetadata(video, options.signal);

    const rawDuration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : (probed?.durationSec ?? NaN);
    validateVideoDuration(rawDuration, options.maxDurationSec);

    const sourceWidth = video.videoWidth || probed?.width || 0;
    const sourceHeight = video.videoHeight || probed?.height || 0;
    const targetDims = calculateTargetDimensions(sourceWidth, sourceHeight, options.maxShortEdge);
    const effectiveBitrate = computeTargetBitrate(
      options.targetBitrate,
      rawDuration,
      options.maxOutputBytes
    );

    canvas = document.createElement('canvas');
    canvas.width = targetDims.width;
    canvas.height = targetDims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new VideoCompressionError('UNSUPPORTED', 'Canvas 2D context is unavailable.');
    }

    const captureFps = Math.min(DEFAULT_MAX_FPS, Math.max(1, Math.round(options.maxFrameRate)));
    stream = canvas.captureStream(captureFps);

    recorder = new MediaRecorder(stream, {
      mimeType: chosen.mimeType,
      videoBitsPerSecond: effectiveBitrate,
    });

    const chunks: BlobPart[] = [];
    let aborted = false;

    const blob = await new Promise<Blob>((resolve, reject) => {
      const activeRecorder = recorder!;
      let settled = false;

      const finishError = (err: Error) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      const finishStop = () => {
        if (settled) return;
        if (aborted) {
          finishError(new VideoCompressionError('CANCELED', 'Video compression was canceled.'));
          return;
        }
        settled = true;
        resolve(new Blob(chunks, { type: chosen.mimeType.split(';')[0] }));
      };

      const onAbort = () => {
        aborted = true;
        video.pause();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (activeRecorder.state !== 'inactive') {
          activeRecorder.stop();
        } else {
          finishError(new VideoCompressionError('CANCELED', 'Video compression was canceled.'));
        }
      };

      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
        removeAbortListener = () => options.signal?.removeEventListener('abort', onAbort);
      }

      activeRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };
      activeRecorder.onerror = () => {
        finishError(
          new VideoCompressionError('FAILED', 'MediaRecorder failed while compressing video.')
        );
      };
      activeRecorder.onstop = finishStop;

      const drawFrame = () => {
        if (aborted || settled) return;
        ctx.drawImage(video, 0, 0, targetDims.width, targetDims.height);
        options.onProgress?.(Math.min(0.99, video.currentTime / rawDuration), video.currentTime);
        if (!video.ended && !video.paused) {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      video.onended = () => {
        ctx.drawImage(video, 0, 0, targetDims.width, targetDims.height);
        if (activeRecorder.state !== 'inactive') {
          activeRecorder.stop();
        }
      };

      activeRecorder.start(250);
      video
        .play()
        .then(() => {
          rafId = requestAnimationFrame(drawFrame);
        })
        .catch(() => {
          if (activeRecorder.state !== 'inactive') {
            activeRecorder.stop();
          }
          finishError(
            new VideoCompressionError(
              'FAILED',
              'Could not play the selected video for fallback compression.'
            )
          );
        });
    });

    if (blob.size <= 0) {
      throw new VideoCompressionError('FAILED', 'Fallback compression produced an empty video.');
    }

    const isMp4Container = probed?.isMp4Container ?? file.type.trim().toLowerCase() === 'video/mp4';
    const isAvcCodec = probed?.isAvcCodec ?? false;

    if (
      shouldKeepOriginalVideo({
        originalBytes: file.size,
        compressedBytes: blob.size,
        originalWidth: sourceWidth,
        originalHeight: sourceHeight,
        maxShortEdge: options.maxShortEdge,
        isMp4Container,
        isAvcCodec,
      })
    ) {
      validateMaxOutputBytes(file.size, options.maxOutputBytes);
      options.onProgress?.(1, rawDuration);
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        savedPercent: 0,
        width: sourceWidth,
        height: sourceHeight,
        durationSec: rawDuration,
        method: 'original',
        elapsedMs: Math.round(performance.now() - startedAtMs),
      };
    }

    validateMaxOutputBytes(blob.size, options.maxOutputBytes);

    const outputMime = chosen.mimeType.split(';')[0];
    const compressedFile = new File(
      [blob],
      buildCompressedFilename(file.name, chosen.extension),
      { type: outputMime, lastModified: Date.now() }
    );

    options.onProgress?.(1, rawDuration);

    return {
      file: compressedFile,
      originalBytes: file.size,
      compressedBytes: compressedFile.size,
      savedPercent: calculateSavedPercent(file.size, compressedFile.size),
      width: targetDims.width,
      height: targetDims.height,
      durationSec: rawDuration,
      method: 'mediarecorder-fallback',
      elapsedMs: Math.round(performance.now() - startedAtMs),
    };
  } finally {
    removeAbortListener?.();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore recorder stop errors during cleanup.
      }
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

/**
 * Validates and compresses a workout video clip on-device to 540p H.264 MP4 (no audio)
 * using hardware-accelerated WebCodecs via `mediabunny`, with automatic MediaRecorder fallback.
 */
export async function compressWorkoutVideo(
  file: File,
  options: CompressWorkoutVideoOptions = {}
): Promise<CompressedVideoResult> {
  const startedAtMs = performance.now();

  if (options.signal?.aborted) {
    throw new VideoCompressionError('CANCELED', 'Video compression was canceled.');
  }

  const resolved = resolveCompressionOptions(options);
  validateVideoFileInput(file, { maxInputBytes: resolved.maxInputBytes });

  let probed: ProbedVideoMetadata | undefined;

  try {
    const { compressWithMediabunny } = await import('./mediabunnyCompress');
    const outcome = await compressWithMediabunny(file, resolved, startedAtMs);
    if (outcome.status === 'ok') {
      return outcome.result;
    }
    probed = outcome.probed;
  } catch (err) {
    if (err instanceof VideoCompressionError && FATAL_ERROR_CODES.has(err.code)) {
      throw err;
    }
  }

  return compressWithMediaRecorderFallback(file, resolved, startedAtMs, probed);
}
