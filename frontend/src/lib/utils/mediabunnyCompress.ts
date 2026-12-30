import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4InputFormat,
  Mp4OutputFormat,
  Output,
  Quality,
  type ConversionVideoOptions,
} from 'mediabunny';
import {
  buildCompressedFilename,
  calculateSavedPercent,
  calculateTargetDimensions,
  computeTargetBitrate,
  resolveTargetFrameRate,
  shouldKeepOriginalVideo,
  validateMaxOutputBytes,
  validateVideoDuration,
  VideoCompressionError,
  type CompressedVideoResult,
  type ProbedVideoMetadata,
  type ResolvedCompressionOptions,
} from './videoUploadHelpers';

export type MediabunnyAttemptOutcome =
  | { status: 'ok'; result: CompressedVideoResult }
  | { status: 'fallback'; reason: string; probed?: ProbedVideoMetadata };

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new VideoCompressionError('CANCELED', 'Video compression was canceled.');
  }
}

function summarizeDiscardedTracks(conversion: Conversion): string {
  if (conversion.discardedTracks.length === 0) {
    return 'no compatible video track';
  }
  return conversion.discardedTracks
    .map((entry) => `${entry.track.type}:${entry.reason}`)
    .join(', ');
}

/**
 * Hardware-accelerated WebCodecs compression powered by `mediabunny`.
 * Lazily imported by `videoUpload.ts` so the main entry bundle stays lean.
 */
export async function compressWithMediabunny(
  file: File,
  options: ResolvedCompressionOptions,
  startedAtMs: number
): Promise<MediabunnyAttemptOutcome> {
  if (typeof VideoDecoder === 'undefined' || typeof VideoEncoder === 'undefined') {
    return { status: 'fallback', reason: 'WebCodecs API is unavailable in this browser context.' };
  }

  throwIfAborted(options.signal);

  let durationSec: number;
  let displayWidth: number;
  let displayHeight: number;
  let isMp4Container: boolean;
  let isAvcCodec: boolean;
  let targetFrameRate: number | undefined;
  let probed: ProbedVideoMetadata | undefined;

  const probeInput = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  try {
    const readable = await probeInput.canRead();
    if (!readable) {
      return {
        status: 'fallback',
        reason: 'Input container format is not supported by the WebCodecs demuxer.',
      };
    }

    const videoTrack = await probeInput.getPrimaryVideoTrack();
    if (!videoTrack) {
      throw new VideoCompressionError(
        'INVALID_TYPE',
        'No video track was found in the selected file.'
      );
    }

    const metadataDuration = await probeInput.getDurationFromMetadata();
    durationSec =
      metadataDuration !== null && metadataDuration > 0
        ? metadataDuration
        : await probeInput.computeDuration();

    // Let duration validation failures abort immediately without falling back.
    validateVideoDuration(durationSec, options.maxDurationSec);

    displayWidth = await videoTrack.getDisplayWidth();
    displayHeight = await videoTrack.getDisplayHeight();

    const inputFormat = await probeInput.getFormat();
    isMp4Container = inputFormat instanceof Mp4InputFormat;

    const sourceCodec = await videoTrack.getCodec();
    isAvcCodec = sourceCodec === 'avc';

    probed = {
      durationSec,
      width: displayWidth,
      height: displayHeight,
      isMp4Container,
      isAvcCodec,
    };

    try {
      const fpsMetrics = await videoTrack.computeFrameRateMetrics();
      targetFrameRate = resolveTargetFrameRate(
        fpsMetrics.bestGuessFrameRate,
        options.maxFrameRate
      );
    } catch {
      targetFrameRate = undefined;
    }
  } finally {
    probeInput.dispose();
  }

  throwIfAborted(options.signal);

  const targetDims = calculateTargetDimensions(displayWidth, displayHeight, options.maxShortEdge);
  const effectiveBitrate = computeTargetBitrate(
    options.targetBitrate,
    durationSec,
    options.maxOutputBytes
  );

  const accelerationAttempts = ['prefer-hardware', 'no-preference'] as const;
  let lastReason = 'WebCodecs transcode did not succeed.';

  for (const hwAccel of accelerationAttempts) {
    throwIfAborted(options.signal);

    const attemptInput = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });

    let removeAbortListener: (() => void) | undefined;

    try {
      const target = new BufferTarget();
      const output = new Output({
        format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
        target,
      });

      const videoOptions: ConversionVideoOptions = {
        width: targetDims.width,
        height: targetDims.height,
        fit: 'contain',
        ...(targetFrameRate !== undefined ? { frameRate: targetFrameRate } : {}),
        codec: 'avc',
        quality: new Quality({ bitrate: effectiveBitrate }),
        forceTranscode: true,
        allowTransformationMetadata: true,
        hardwareAcceleration: hwAccel,
      };

      const conversion = await Conversion.init({
        input: attemptInput,
        output,
        video: videoOptions,
        ...(options.stripAudio ? { audio: { discard: true } } : {}),
        showWarnings: false,
      });

      const hasOutputVideo = conversion.utilizedTracks.some((track) => track.isVideoTrack());
      if (!conversion.isValid || !hasOutputVideo) {
        lastReason = `Hardware mode "${hwAccel}" invalid (${summarizeDiscardedTracks(conversion)}).`;
        continue;
      }

      conversion.onProgress = (progress, processedTime) => {
        options.onProgress?.(Math.min(1, Math.max(0, progress)), processedTime);
      };

      if (options.signal) {
        const onAbort = () => {
          void conversion.cancel();
        };
        if (options.signal.aborted) {
          throw new VideoCompressionError('CANCELED', 'Video compression was canceled.');
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
        removeAbortListener = () => options.signal?.removeEventListener('abort', onAbort);
      }

      await conversion.execute();

      throwIfAborted(options.signal);

      if (!target.buffer || target.buffer.byteLength === 0) {
        lastReason = `Hardware mode "${hwAccel}" produced an empty output buffer.`;
        continue;
      }

      if (
        shouldKeepOriginalVideo({
          originalBytes: file.size,
          compressedBytes: target.buffer.byteLength,
          originalWidth: displayWidth,
          originalHeight: displayHeight,
          maxShortEdge: options.maxShortEdge,
          isMp4Container,
          isAvcCodec,
        })
      ) {
        validateMaxOutputBytes(file.size, options.maxOutputBytes);
        options.onProgress?.(1, durationSec);
        return {
          status: 'ok',
          result: {
            file,
            originalBytes: file.size,
            compressedBytes: file.size,
            savedPercent: 0,
            width: displayWidth,
            height: displayHeight,
            durationSec,
            method: 'original',
            elapsedMs: Math.round(performance.now() - startedAtMs),
          },
        };
      }

      validateMaxOutputBytes(target.buffer.byteLength, options.maxOutputBytes);

      const compressedFile = new File(
        [target.buffer],
        buildCompressedFilename(file.name, 'mp4'),
        { type: 'video/mp4', lastModified: Date.now() }
      );

      options.onProgress?.(1, durationSec);

      return {
        status: 'ok',
        result: {
          file: compressedFile,
          originalBytes: file.size,
          compressedBytes: compressedFile.size,
          savedPercent: calculateSavedPercent(file.size, compressedFile.size),
          width: targetDims.width,
          height: targetDims.height,
          durationSec,
          method: 'webcodecs-mediabunny',
          elapsedMs: Math.round(performance.now() - startedAtMs),
        },
      };
    } catch (err) {
      if (err instanceof ConversionCanceledError || options.signal?.aborted) {
        throw new VideoCompressionError('CANCELED', 'Video compression was canceled.');
      }
      if (err instanceof VideoCompressionError) {
        throw err;
      }
      lastReason =
        err instanceof Error
          ? `Hardware mode "${hwAccel}" failed: ${err.message}`
          : `Hardware mode "${hwAccel}" failed.`;
    } finally {
      removeAbortListener?.();
      attemptInput.dispose();
    }
  }

  return {
    status: 'fallback',
    reason: lastReason,
    probed,
  };
}
