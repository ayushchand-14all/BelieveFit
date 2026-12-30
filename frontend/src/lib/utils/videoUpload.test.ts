import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompressedFilename,
  calculateSavedPercent,
  calculateTargetDimensions,
  computeTargetBitrate,
  DEFAULT_MAX_DURATION_SEC,
  DEFAULT_MAX_INPUT_BYTES,
  formatBytes,
  isAcceptedVideoFile,
  resolveTargetFrameRate,
  shouldKeepOriginalVideo,
  toEvenDimension,
  validateMaxOutputBytes,
  validateVideoDuration,
  validateVideoFileInput,
  VideoCompressionError,
} from './videoUploadHelpers';

test('toEvenDimension produces even integers >= 2 without rounding odd values up', () => {
  assert.equal(toEvenDimension(540), 540);
  assert.equal(toEvenDimension(539.9999), 540);
  assert.equal(toEvenDimension(361), 360);
  assert.equal(toEvenDimension(675), 674);
  assert.equal(toEvenDimension(1), 2);
});

test('calculateTargetDimensions scales shorter edge to 540p, keeps even sizes, and never upscales', () => {
  assert.deepEqual(calculateTargetDimensions(1080, 1920), {
    width: 540,
    height: 960,
    scaled: true,
  });

  assert.deepEqual(calculateTargetDimensions(1920, 1080), {
    width: 960,
    height: 540,
    scaled: true,
  });

  assert.deepEqual(calculateTargetDimensions(1080, 1080), {
    width: 540,
    height: 540,
    scaled: true,
  });

  // Never upscale videos whose shorter edge is already <= 540px
  assert.deepEqual(calculateTargetDimensions(360, 640), {
    width: 360,
    height: 640,
    scaled: false,
  });
  assert.deepEqual(calculateTargetDimensions(480, 360), {
    width: 480,
    height: 360,
    scaled: false,
  });

  // Odd dimensions always round to even integers
  const oddSmall = calculateTargetDimensions(361, 641);
  assert.deepEqual(oddSmall, { width: 360, height: 640, scaled: false });
  assert.equal(oddSmall.width % 2, 0);
  assert.equal(oddSmall.height % 2, 0);

  const oddFourByFive = calculateTargetDimensions(1080, 1350);
  assert.deepEqual(oddFourByFive, { width: 540, height: 674, scaled: true });
  assert.equal(oddFourByFive.width % 2, 0);
  assert.equal(oddFourByFive.height % 2, 0);

  const oddLarge = calculateTargetDimensions(1081, 1921);
  assert.equal(oddLarge.scaled, true);
  assert.equal(oddLarge.width % 2, 0);
  assert.equal(oddLarge.height % 2, 0);
  assert.ok(Math.min(oddLarge.width, oddLarge.height) <= 540);
});

test('calculateTargetDimensions rejects invalid dimensions', () => {
  for (const [w, h] of [
    [0, 1080],
    [1920, -1],
    [Number.NaN, 720],
    [1080, Number.POSITIVE_INFINITY],
  ]) {
    assert.throws(
      () => calculateTargetDimensions(w, h),
      (err: unknown) => err instanceof VideoCompressionError && err.code === 'FAILED'
    );
  }
});

test('validateVideoFileInput accepts supported video formats and rejects invalid or oversized files', () => {
  const validFiles = [
    { name: 'squat.mp4', type: 'video/mp4', size: 1024 },
    { name: 'clip.MOV', type: 'video/quicktime', size: 2048 },
    { name: 'set.webm', type: 'video/webm', size: 4096 },
    { name: 'lift.mkv', type: '', size: 8192 },
    { name: 'press.avi', type: 'application/octet-stream', size: 8192 },
    { name: 'custom.3gp', type: 'video/3gpp', size: 1024 },
  ];

  for (const file of validFiles) {
    assert.equal(isAcceptedVideoFile(file), true, `${file.name} should be accepted`);
    assert.doesNotThrow(() => validateVideoFileInput(file));
  }

  for (const badFile of [
    { name: 'photo.jpg', type: 'image/jpeg', size: 1024 },
    { name: 'plan.pdf', type: 'application/pdf', size: 1024 },
    { name: 'notes.txt', type: 'text/plain', size: 1024 },
  ]) {
    assert.throws(
      () => validateVideoFileInput(badFile),
      (err: unknown) => err instanceof VideoCompressionError && err.code === 'INVALID_TYPE'
    );
  }

  assert.throws(
    () => validateVideoFileInput({ name: 'empty.mp4', type: 'video/mp4', size: 0 }),
    (err: unknown) => err instanceof VideoCompressionError && err.code === 'INVALID_TYPE'
  );

  assert.throws(
    () =>
      validateVideoFileInput({
        name: 'huge.mp4',
        type: 'video/mp4',
        size: DEFAULT_MAX_INPUT_BYTES + 1,
      }),
    (err: unknown) => err instanceof VideoCompressionError && err.code === 'FILE_TOO_LARGE'
  );

  assert.throws(
    () =>
      validateVideoFileInput(
        { name: 'medium.mp4', type: 'video/mp4', size: 15 * 1024 * 1024 },
        { maxInputBytes: 10 * 1024 * 1024 }
      ),
    (err: unknown) => err instanceof VideoCompressionError && err.code === 'FILE_TOO_LARGE'
  );
});

test('validateVideoDuration enforces the 60s default and supports custom overrides', () => {
  assert.doesNotThrow(() => validateVideoDuration(12));
  assert.doesNotThrow(() => validateVideoDuration(DEFAULT_MAX_DURATION_SEC));

  assert.throws(
    () => validateVideoDuration(60.5),
    (err: unknown) =>
      err instanceof VideoCompressionError &&
      err.code === 'DURATION_EXCEEDED' &&
      err.message.includes('60s')
  );

  assert.throws(
    () => validateVideoDuration(95),
    (err: unknown) => err instanceof VideoCompressionError && err.code === 'DURATION_EXCEEDED'
  );

  assert.doesNotThrow(() => validateVideoDuration(75, 90));

  for (const invalid of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => validateVideoDuration(invalid),
      (err: unknown) => err instanceof VideoCompressionError && err.code === 'FAILED'
    );
  }
});

test('computeTargetBitrate and validateMaxOutputBytes respect output caps', () => {
  assert.equal(computeTargetBitrate(1_100_000, 20), 1_100_000);
  assert.equal(computeTargetBitrate(1_100_000, 60, 4_000_000), 480_000);
  assert.equal(computeTargetBitrate(1_100_000, 60, 500_000), 250_000);

  assert.doesNotThrow(() => validateMaxOutputBytes(3_000_000, 4_000_000));
  assert.throws(
    () => validateMaxOutputBytes(4_500_000, 4_000_000),
    (err: unknown) => err instanceof VideoCompressionError && err.code === 'OUTPUT_TOO_LARGE'
  );
});

test('resolveTargetFrameRate caps >30 FPS clips without upscaling lower frame rates', () => {
  assert.equal(resolveTargetFrameRate(60), 30);
  assert.equal(resolveTargetFrameRate(59.94), 30);
  assert.equal(resolveTargetFrameRate(30), undefined);
  assert.equal(resolveTargetFrameRate(29.97), undefined);
  assert.equal(resolveTargetFrameRate(24), undefined);
  assert.equal(resolveTargetFrameRate(null), undefined);
  assert.equal(resolveTargetFrameRate(undefined), undefined);
});

test('calculateSavedPercent handles reductions and non-smaller outputs cleanly', () => {
  assert.equal(calculateSavedPercent(48.2 * 1024 * 1024, 3.4 * 1024 * 1024), 93);
  assert.equal(calculateSavedPercent(1_000_000, 1_000_000), 0);
  assert.equal(calculateSavedPercent(1_000_000, 1_200_000), 0);
  assert.equal(calculateSavedPercent(0, 500), 0);
});

test('shouldKeepOriginalVideo only preserves already-optimal H.264 MP4 <= 540p clips', () => {
  assert.equal(
    shouldKeepOriginalVideo({
      originalBytes: 2_000_000,
      compressedBytes: 2_500_000,
      originalWidth: 540,
      originalHeight: 960,
      maxShortEdge: 540,
      isMp4Container: true,
      isAvcCodec: true,
    }),
    true
  );

  // Larger than 540p -> re-encode
  assert.equal(
    shouldKeepOriginalVideo({
      originalBytes: 2_000_000,
      compressedBytes: 2_500_000,
      originalWidth: 1080,
      originalHeight: 1920,
      maxShortEdge: 540,
      isMp4Container: true,
      isAvcCodec: true,
    }),
    false
  );

  // Non-MP4 container -> re-encode
  assert.equal(
    shouldKeepOriginalVideo({
      originalBytes: 2_000_000,
      compressedBytes: 2_500_000,
      originalWidth: 540,
      originalHeight: 960,
      maxShortEdge: 540,
      isMp4Container: false,
      isAvcCodec: true,
    }),
    false
  );

  // Non-AVC codec (e.g. HEVC / VP9) -> re-encode
  assert.equal(
    shouldKeepOriginalVideo({
      originalBytes: 2_000_000,
      compressedBytes: 2_500_000,
      originalWidth: 540,
      originalHeight: 960,
      maxShortEdge: 540,
      isMp4Container: true,
      isAvcCodec: false,
    }),
    false
  );

  // Compressed is smaller -> use compressed
  assert.equal(
    shouldKeepOriginalVideo({
      originalBytes: 3_000_000,
      compressedBytes: 2_500_000,
      originalWidth: 540,
      originalHeight: 960,
      maxShortEdge: 540,
      isMp4Container: true,
      isAvcCodec: true,
    }),
    false
  );
});

test('buildCompressedFilename and formatBytes produce clean labels', () => {
  assert.equal(buildCompressedFilename('IMG_1234.MOV', 'mp4'), 'IMG_1234_540p.mp4');
  assert.equal(buildCompressedFilename('my squat set.mp4', 'mp4'), 'my_squat_set_540p.mp4');
  assert.equal(buildCompressedFilename('already_540p.mp4', 'mp4'), 'already_540p.mp4');
  assert.equal(buildCompressedFilename('clip.webm', 'webm'), 'clip_540p.webm');

  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(840 * 1024), '840 KB');
  assert.equal(formatBytes(3.4 * 1024 * 1024), '3.4 MB');
  assert.equal(formatBytes(48.2 * 1024 * 1024), '48.2 MB');
});
