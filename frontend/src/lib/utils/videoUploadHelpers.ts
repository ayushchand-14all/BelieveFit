export type VideoCompressionMethod =
  | 'webcodecs-mediabunny'
  | 'mediarecorder-fallback'
  | 'original';

export type VideoCompressionErrorCode =
  | 'INVALID_TYPE'
  | 'FILE_TOO_LARGE'
  | 'DURATION_EXCEEDED'
  | 'OUTPUT_TOO_LARGE'
  | 'CANCELED'
  | 'UNSUPPORTED'
  | 'FAILED';

export interface VideoFileLike {
  name: string;
  type: string;
  size: number;
}

export interface TargetDimensions {
  width: number;
  height: number;
  scaled: boolean;
}

export interface CompressWorkoutVideoOptions {
  /** Maximum length of the shorter video edge in pixels. Defaults to 540. */
  maxShortEdge?: number;
  /** Maximum output frame rate in FPS (never upscales lower-FPS sources). Defaults to 30. */
  maxFrameRate?: number;
  /** Target video bitrate in bits per second. Defaults to 1.1 Mbps. */
  targetBitrate?: number;
  /** Maximum input clip duration in seconds. Defaults to 60. */
  maxDurationSec?: number;
  /** Maximum raw input file size in bytes. Defaults to 500 MB (matches app.py). */
  maxInputBytes?: number;
  /** Optional ceiling on compressed output file size in bytes. */
  maxOutputBytes?: number;
  /** Strip audio tracks by default since voice_coach.py mixes its own narration. */
  stripAudio?: boolean;
  /** Receives normalized progress in [0, 1] and optional processed timestamp in seconds. */
  onProgress?: (progress: number, processedTimeSec?: number) => void;
  /** Allows callers to cancel an in-flight compression cleanly. */
  signal?: AbortSignal;
}

export interface ResolvedCompressionOptions {
  maxShortEdge: number;
  maxFrameRate: number;
  targetBitrate: number;
  maxDurationSec: number;
  maxInputBytes: number;
  maxOutputBytes?: number;
  stripAudio: boolean;
  onProgress?: (progress: number, processedTimeSec?: number) => void;
  signal?: AbortSignal;
}

export interface CompressedVideoResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  width: number;
  height: number;
  durationSec: number;
  method: VideoCompressionMethod;
  elapsedMs: number;
}

export interface ProbedVideoMetadata {
  durationSec?: number;
  width?: number;
  height?: number;
  isMp4Container?: boolean;
  isAvcCodec?: boolean;
}

export const DEFAULT_MAX_SHORT_EDGE = 540;
export const DEFAULT_MAX_FPS = 30;
export const DEFAULT_TARGET_VIDEO_BITRATE = 1_100_000;
export const DEFAULT_MAX_DURATION_SEC = 60;
export const DEFAULT_MAX_INPUT_BYTES = 500 * 1024 * 1024; // 500 MB ceiling matching app.py
export const DEFAULT_STRIP_AUDIO = true;

export const ACCEPTED_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.m4v',
]);

export const VIDEO_FILE_ACCEPT_ATTR =
  'video/mp4,video/quicktime,video/webm,video/x-matroska,video/x-msvideo,.mp4,.mov,.webm,.mkv,.avi,video/*';

export class VideoCompressionError extends Error {
  readonly code: VideoCompressionErrorCode;

  constructor(code: VideoCompressionErrorCode, message: string) {
    super(message);
    this.name = 'VideoCompressionError';
    this.code = code;
  }
}

/**
 * Rounds a positive pixel dimension to an even integer (>= 2) for H.264/AVC compatibility.
 * Floating-point values like 539.9999 snap to 540; odd integers round down so output
 * dimensions never exceed the source or target cap.
 */
export function toEvenDimension(value: number): number {
  const rounded = Math.round(value);
  return Math.max(2, rounded - (rounded % 2));
}

/**
 * Calculates aspect-preserving, even-integer target dimensions where the shorter edge
 * is capped at `maxShortEdge` without upscaling smaller videos.
 */
export function calculateTargetDimensions(
  displayWidth: number,
  displayHeight: number,
  maxShortEdge: number = DEFAULT_MAX_SHORT_EDGE
): TargetDimensions {
  if (
    !Number.isFinite(displayWidth) ||
    !Number.isFinite(displayHeight) ||
    !Number.isFinite(maxShortEdge) ||
    displayWidth <= 0 ||
    displayHeight <= 0 ||
    maxShortEdge <= 0
  ) {
    throw new VideoCompressionError(
      'FAILED',
      'Could not determine valid video dimensions for compression.'
    );
  }

  const safeCap = toEvenDimension(maxShortEdge);
  const shortEdge = Math.min(displayWidth, displayHeight);
  const scaled = shortEdge > safeCap;
  const scale = scaled ? safeCap / shortEdge : 1;

  return {
    width: toEvenDimension(displayWidth * scale),
    height: toEvenDimension(displayHeight * scale),
    scaled,
  };
}

/**
 * Extracts a lowercase file extension (including the leading dot), or '' if absent.
 */
export function getFileExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex < 0 || dotIndex === filename.length - 1) {
    return '';
  }
  return filename.slice(dotIndex).toLowerCase();
}

/**
 * Checks whether a file matches accepted video MIME types or extensions.
 */
export function isAcceptedVideoFile(file: Pick<VideoFileLike, 'name' | 'type'>): boolean {
  const mime = file.type.trim().toLowerCase();
  const ext = getFileExtension(file.name.trim());

  if (mime.length > 0) {
    if (mime.startsWith('video/')) {
      return true;
    }
    return mime === 'application/octet-stream' && ACCEPTED_VIDEO_EXTENSIONS.has(ext);
  }

  return ACCEPTED_VIDEO_EXTENSIONS.has(ext);
}

/**
 * Validates file format, non-empty size, and raw byte ceiling prior to decoding.
 */
export function validateVideoFileInput(
  file: VideoFileLike,
  options?: { maxInputBytes?: number }
): void {
  const maxInputBytes = options?.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;

  if (!isAcceptedVideoFile(file)) {
    throw new VideoCompressionError(
      'INVALID_TYPE',
      'Unsupported video format. Please select an MP4, MOV, WebM, MKV, or AVI file.'
    );
  }

  if (file.size <= 0) {
    throw new VideoCompressionError('INVALID_TYPE', 'Selected video file is empty.');
  }

  if (file.size > maxInputBytes) {
    const limitMb = Math.round(maxInputBytes / (1024 * 1024));
    throw new VideoCompressionError(
      'FILE_TOO_LARGE',
      `Video exceeds the ${limitMb} MB raw file limit. Please choose a smaller clip.`
    );
  }
}

/**
 * Validates clip duration against the configurable ceiling (default 60 seconds).
 */
export function validateVideoDuration(
  durationSec: number,
  maxDurationSec: number = DEFAULT_MAX_DURATION_SEC
): void {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new VideoCompressionError('FAILED', 'Could not determine video duration.');
  }

  if (durationSec > maxDurationSec) {
    throw new VideoCompressionError(
      'DURATION_EXCEEDED',
      `Video is ${Math.round(durationSec)}s long, which exceeds the ${maxDurationSec}s maximum clip length. Please trim the clip and try again.`
    );
  }
}

/**
 * Computes the video bitrate target, lowering it when `maxOutputBytes` requires a tighter budget.
 */
export function computeTargetBitrate(
  defaultBitrate: number,
  durationSec: number,
  maxOutputBytes?: number
): number {
  if (maxOutputBytes !== undefined && maxOutputBytes > 0 && durationSec > 0) {
    const budgetBps = Math.floor((maxOutputBytes * 8 * 0.9) / durationSec);
    return Math.max(250_000, Math.min(defaultBitrate, budgetBps));
  }
  return defaultBitrate;
}

/**
 * Enforces an optional maximum byte size ceiling on the final output file.
 */
export function validateMaxOutputBytes(outputBytes: number, maxOutputBytes?: number): void {
  if (maxOutputBytes !== undefined && maxOutputBytes > 0 && outputBytes > maxOutputBytes) {
    throw new VideoCompressionError(
      'OUTPUT_TOO_LARGE',
      `Optimized video is ${formatBytes(outputBytes)}, which exceeds the ${formatBytes(maxOutputBytes)} output limit.`
    );
  }
}

/**
 * Caps high-FPS sources to `maxFrameRate` while returning undefined for lower-FPS or
 * ~30 FPS sources so frames are never upscaled or unnecessarily re-timed.
 */
export function resolveTargetFrameRate(
  sourceFps: number | null | undefined,
  maxFrameRate: number = DEFAULT_MAX_FPS
): number | undefined {
  if (
    sourceFps !== null &&
    sourceFps !== undefined &&
    Number.isFinite(sourceFps) &&
    sourceFps > maxFrameRate + 0.5
  ) {
    return maxFrameRate;
  }
  return undefined;
}

/**
 * Computes percentage of bytes saved, clamped cleanly to [0, 100].
 */
export function calculateSavedPercent(originalBytes: number, compressedBytes: number): number {
  if (originalBytes <= 0 || compressedBytes >= originalBytes) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)));
}

/**
 * Smart "never make it bigger" decision: preserves the original file only when it is
 * already an H.264/AVC MP4 within the short-edge cap and no larger than the re-encoded output.
 */
export function shouldKeepOriginalVideo(params: {
  originalBytes: number;
  compressedBytes: number;
  originalWidth: number;
  originalHeight: number;
  maxShortEdge: number;
  isMp4Container: boolean;
  isAvcCodec: boolean;
}): boolean {
  return (
    params.isMp4Container &&
    params.isAvcCodec &&
    Math.min(params.originalWidth, params.originalHeight) <= params.maxShortEdge &&
    params.originalBytes <= params.compressedBytes
  );
}

/**
 * Builds a clean output filename with a `_540p.<ext>` suffix (avoiding duplicate suffixes).
 */
export function buildCompressedFilename(
  originalName: string,
  extension: 'mp4' | 'webm' = 'mp4'
): string {
  const trimmed = originalName.trim();
  const ext = getFileExtension(trimmed);
  const rawBase = ext ? trimmed.slice(0, -ext.length) : trimmed;
  const safeBase = rawBase.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'workout';
  const baseWithTag = safeBase.endsWith('_540p') ? safeBase : `${safeBase}_540p`;
  return `${baseWithTag}.${extension}`;
}

/**
 * Formats byte counts into compact human-readable strings for UI badges and errors.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Merges user-supplied compression options with conservative BelieveFit defaults.
 */
export function resolveCompressionOptions(
  options: CompressWorkoutVideoOptions = {}
): ResolvedCompressionOptions {
  return {
    maxShortEdge: options.maxShortEdge ?? DEFAULT_MAX_SHORT_EDGE,
    maxFrameRate: options.maxFrameRate ?? DEFAULT_MAX_FPS,
    targetBitrate: options.targetBitrate ?? DEFAULT_TARGET_VIDEO_BITRATE,
    maxDurationSec: options.maxDurationSec ?? DEFAULT_MAX_DURATION_SEC,
    maxInputBytes: options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES,
    maxOutputBytes: options.maxOutputBytes,
    stripAudio: options.stripAudio ?? DEFAULT_STRIP_AUDIO,
    onProgress: options.onProgress,
    signal: options.signal,
  };
}
