import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { SKELETON_CONNECTIONS, type NormalizedLandmark } from '../../lib/pose/types';
import type { AngleOverlayLabel, JointStatusMap } from '../../lib/exercise-analysis/exercises/types';

export interface PoseSkeletonFrame {
  landmarks: NormalizedLandmark[];
  jointStatuses: JointStatusMap;
  angleLabels: AngleOverlayLabel[];
  isLowConfidence: boolean;
}

export interface PoseSkeletonCanvasHandle {
  renderFrame: (frame: PoseSkeletonFrame) => void;
}

export interface PoseSkeletonCanvasProps {
  landmarks: NormalizedLandmark[];
  jointStatuses: JointStatusMap;
  angleLabels: AngleOverlayLabel[];
  showAngleLabels: boolean;
  isLowConfidence: boolean;
  width: number;
  height: number;
  mirrored?: boolean;
}

interface PaintOptions {
  width: number;
  height: number;
  showAngleLabels: boolean;
  mirrored: boolean;
}

const STATUS_COLOR: Record<string, string> = {
  good: '#6ee787',
  attention: '#fbbf24',
  alert: '#f87171',
  muted: '#64748b',
};

function paintPoseSkeleton(
  canvas: HTMLCanvasElement,
  frame: PoseSkeletonFrame,
  options: PaintOptions
): void {
  const { width, height, showAngleLabels, mirrored } = options;
  const { landmarks, jointStatuses, angleLabels, isLowConfidence } = frame;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.floor(width * dpr));
  const pixelHeight = Math.max(1, Math.floor(height * dpr));

  // Avoid reallocating the backing store on every animation frame when size is unchanged.
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  if (!landmarks.length) return;

  const toPx = (lm: NormalizedLandmark) => ({
    x: (mirrored ? 1 - lm.x : lm.x) * width,
    y: lm.y * height,
    vis: lm.visibility ?? 1,
  });

  // Draw bone connections
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [aIdx, bIdx] of SKELETON_CONNECTIONS) {
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!a || !b) continue;
    const vis = Math.min(a.visibility ?? 1, b.visibility ?? 1);
    if (vis < 0.22) continue;

    const pa = toPx(a);
    const pb = toPx(b);
    const stA = jointStatuses[aIdx];
    const stB = jointStatuses[bIdx];
    const color = isLowConfidence
      ? 'rgba(248, 113, 113, 0.5)'
      : stA === 'alert' || stB === 'alert'
        ? STATUS_COLOR.alert
        : stA === 'attention' || stB === 'attention'
          ? STATUS_COLOR.attention
          : '#4cc9f0';

    ctx.strokeStyle = color;
    ctx.globalAlpha = isLowConfidence ? 0.55 : Math.max(0.45, Math.min(0.95, vis));
    ctx.lineWidth = Math.max(2.2, Math.min(4, width / 180));
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  // Draw key joints
  ctx.globalAlpha = 1;
  const keyIndices = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
  for (const idx of keyIndices) {
    const lm = landmarks[idx];
    if (!lm || (lm.visibility ?? 1) < 0.2) continue;
    const p = toPx(lm);
    const status = jointStatuses[idx] ?? 'good';
    const stroke = isLowConfidence ? STATUS_COLOR.alert : STATUS_COLOR[status] ?? '#4cc9f0';

    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, idx === 0 ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Optional angle badges (never color-only: includes numeric + text label)
  if (showAngleLabels && !isLowConfidence) {
    ctx.font = '600 12px "JetBrains Mono", monospace';
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    const overlaps = (a: { x: number; y: number; w: number; h: number }) =>
      placed.some(
        (b) => a.x < b.x + b.w + 4 && a.x + a.w + 4 > b.x && a.y < b.y + b.h + 4 && a.y + a.h + 4 > b.y
      );

    for (const lbl of angleLabels) {
      const lm = landmarks[lbl.landmarkIndex];
      if (!lm) continue;
      const p = toPx(lm);
      const text = `${lbl.label} ${lbl.valueDeg}°`;
      const metrics = ctx.measureText(text);
      const padX = 7;
      const boxW = metrics.width + padX * 2;
      const boxH = 22;

      const candidates = [
        { x: p.x + 14, y: p.y - boxH / 2 },
        { x: p.x - boxW - 14, y: p.y - boxH / 2 },
        { x: p.x + 14, y: p.y - boxH - 12 },
        { x: p.x - boxW - 14, y: p.y - boxH - 12 },
        { x: p.x + 14, y: p.y + 12 },
        { x: p.x - boxW - 14, y: p.y + 12 },
      ].map((c) => ({
        x: Math.min(width - boxW - 8, Math.max(8, c.x)),
        y: Math.min(height - boxH - 8, Math.max(8, c.y)),
        w: boxW,
        h: boxH,
      }));

      const chosen = candidates.find((c) => !overlaps(c)) ?? candidates[0];
      placed.push(chosen);

      ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
      ctx.strokeStyle = STATUS_COLOR[lbl.status] ?? '#4cc9f0';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(chosen.x, chosen.y, chosen.w, chosen.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(text, chosen.x + padX, chosen.y + 15);
    }
  }
}

/**
 * Renders a crisp high-DPI pose skeleton overlay on top of the camera feed or simulated frame.
 * Avoids React re-render overhead by painting straight to a 2D canvas, either via props or
 * imperatively through `ref.current.renderFrame(...)` inside requestAnimationFrame.
 */
export const PoseSkeletonCanvas = forwardRef<PoseSkeletonCanvasHandle, PoseSkeletonCanvasProps>(
  function PoseSkeletonCanvas(
    {
      landmarks,
      jointStatuses,
      angleLabels,
      showAngleLabels,
      isLowConfidence,
      width,
      height,
      mirrored = false,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const widthRef = useRef(width);
    const heightRef = useRef(height);
    const showAngleLabelsRef = useRef(showAngleLabels);
    const mirroredRef = useRef(mirrored);
    const lastImperativeFrameRef = useRef<PoseSkeletonFrame | null>(null);

    widthRef.current = width;
    heightRef.current = height;
    showAngleLabelsRef.current = showAngleLabels;
    mirroredRef.current = mirrored;

    useImperativeHandle(
      ref,
      () => ({
        renderFrame(frame: PoseSkeletonFrame): void {
          const canvas = canvasRef.current;
          lastImperativeFrameRef.current = frame.landmarks.length ? frame : null;
          if (!canvas) return;
          paintPoseSkeleton(canvas, frame, {
            width: widthRef.current,
            height: heightRef.current,
            showAngleLabels: showAngleLabelsRef.current,
            mirrored: mirroredRef.current,
          });
        },
      }),
      []
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      if (landmarks.length > 0) {
        lastImperativeFrameRef.current = null;
        paintPoseSkeleton(
          canvas,
          { landmarks, jointStatuses, angleLabels, isLowConfidence },
          { width, height, showAngleLabels, mirrored }
        );
        return;
      }

      const frameToPaint = lastImperativeFrameRef.current ?? {
        landmarks,
        jointStatuses,
        angleLabels,
        isLowConfidence,
      };
      paintPoseSkeleton(canvas, frameToPaint, {
        width,
        height,
        showAngleLabels,
        mirrored,
      });
    }, [landmarks, jointStatuses, angleLabels, showAngleLabels, isLowConfidence, width, height, mirrored]);

    return (
      <canvas
        ref={canvasRef}
        data-testid="pose-skeleton-canvas"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />
    );
  }
);

PoseSkeletonCanvas.displayName = 'PoseSkeletonCanvas';
