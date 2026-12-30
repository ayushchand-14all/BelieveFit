'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';

export interface LiquidToggleProps {
  /** Controlled checked state. */
  checked?: boolean;
  /** Initial checked state when uncontrolled. */
  defaultChecked?: boolean;
  /** Called when the switch toggles. */
  onChange?: (checked: boolean) => void;
  /** Disables interaction and softens chrome. */
  disabled?: boolean;
  /** Motion speed multiplier (0.4 to 2.0). */
  speed?: number;
  /** Liquid velocity elongation intensity (0 to 1). */
  stretch?: number;
  /** Perimeter bevel stroke width in pixels. */
  stroke?: number;
  /** Active track fill color (hex or rgb). Defaults to adaptive monochrome. */
  color?: string;
  /** Inactive track fill color (hex or rgb). Defaults to adaptive monochrome. */
  offColor?: string;
  /** Track width in pixels. */
  width?: number;
  /** Track height in pixels. */
  height?: number;
  /** Accessible label for screen readers. */
  label?: string;
  /** Label shown when active (if showLabels is enabled). */
  onLabel?: string;
  /** Label shown when inactive (if showLabels is enabled). */
  offLabel?: string;
  /** Whether to render visible state labels beside the switch. */
  showLabels?: boolean;
  className?: string;
  id?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function getRelativeLuminance(color: string | undefined): number | null {
  if (!color) return null;
  const trimmed = color.trim();
  let r: number;
  let g: number;
  let b: number;

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      r = Number.parseInt(hex[0] + hex[0], 16);
      g = Number.parseInt(hex[1] + hex[1], 16);
      b = Number.parseInt(hex[2] + hex[2], 16);
    } else if (hex.length === 6 || hex.length === 8) {
      r = Number.parseInt(hex.slice(0, 2), 16);
      g = Number.parseInt(hex.slice(2, 4), 16);
      b = Number.parseInt(hex.slice(4, 6), 16);
    } else {
      return null;
    }
  } else {
    const match = trimmed.match(
      /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i,
    );
    if (!match) return null;
    r = Number(match[1]);
    g = Number(match[2]);
    b = Number(match[3]);
  }

  if ([r, g, b].some((v) => Number.isNaN(v))) return null;
  const toLinear = (c: number) => {
    const s = clamp(c / 255, 0, 1);
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function isLightColor(color: string | undefined): boolean | null {
  const lum = getRelativeLuminance(color);
  return lum === null ? null : lum > 0.22;
}

export function LiquidToggle({
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  speed = 1,
  stretch = 0.68,
  stroke = 1.5,
  color,
  offColor,
  width = 100,
  height = 54,
  label = 'Toggle setting',
  onLabel = 'On',
  offLabel = 'Off',
  showLabels = false,
  className = '',
  id,
}: LiquidToggleProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const prefersReducedMotion = Boolean(useReducedMotion());

  const isControlled = checked !== undefined;
  const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked);
  const isChecked = isControlled ? checked : uncontrolledChecked;

  const [isPressed, setIsPressed] = useState(false);

  const safeHeight = clamp(Number.isFinite(height) ? height : 54, 30, 120);
  const minCompatibleWidth = Math.round(safeHeight * 1.55);
  const safeWidth = clamp(
    Number.isFinite(width) ? width : 100,
    minCompatibleWidth,
    Math.max(220, minCompatibleWidth),
  );
  const safeSpeed = clamp(Number.isFinite(speed) ? speed : 1, 0.35, 2.2);
  const safeStretch = prefersReducedMotion
    ? 0
    : clamp(Number.isFinite(stretch) ? stretch : 0.68, 0, 1);
  const safeStroke = clamp(Number.isFinite(stroke) ? stroke : 1.5, 0, 4);

  const pad = Math.max(4, Math.round(safeHeight * 0.092));
  const thumbD = safeHeight - pad * 2;
  const innerW = safeWidth - pad * 2;
  const maxTravel = Math.max(1, innerW - thumbD);

  const target = useMotionValue(isChecked ? 1 : 0);

  const leadStiffness = 440 * safeSpeed;
  const leadDamping = 28 * Math.sqrt(safeSpeed);
  const trailRatio = 1 - safeStretch * 0.56;
  const trailStiffness =
    safeStretch === 0 ? leadStiffness : Math.max(95, leadStiffness * trailRatio);
  const trailDamping =
    safeStretch === 0
      ? leadDamping
      : Math.max(14, leadDamping * (0.88 + (1 - safeStretch) * 0.12));

  const lead = useSpring(target, {
    stiffness: leadStiffness,
    damping: leadDamping,
    mass: 0.72,
  });

  const trail = useSpring(target, {
    stiffness: trailStiffness,
    damping: trailDamping,
    mass: 0.72 + safeStretch * 0.2,
  });

  const pressTarget = useMotionValue(0);
  const pressSpring = useSpring(pressTarget, {
    stiffness: 520,
    damping: 32,
  });

  const setProgressImmediateOrSpring = useCallback(
    (val: number) => {
      target.set(val);
      if (prefersReducedMotion) {
        lead.jump(val);
        trail.jump(val);
      }
    },
    [lead, prefersReducedMotion, target, trail],
  );

  useEffect(() => {
    setProgressImmediateOrSpring(isChecked ? 1 : 0);
  }, [isChecked, setProgressImmediateOrSpring]);

  useEffect(() => {
    const nextPress = isPressed && !disabled && safeStretch > 0 ? 1 : 0;
    pressTarget.set(nextPress);
    if (prefersReducedMotion || safeStretch === 0) {
      pressSpring.jump(nextPress);
    }
  }, [disabled, isPressed, prefersReducedMotion, pressSpring, pressTarget, safeStretch]);

  // Reactive geometry bounds for live prop tuning.
  const thumbX = useTransform([lead, trail, pressSpring], (values: number[]) => {
    const l = clamp(values[0] ?? 0, 0, 1);
    if (safeStretch === 0) {
      return l * maxTravel;
    }
    const t = clamp(values[1] ?? 0, 0, 1);
    const p = clamp(values[2] ?? 0, 0, 1);
    const pressExpand = p * thumbD * 0.16 * safeStretch;

    const baseMin = Math.min(l, t) * maxTravel;
    const baseMax = Math.max(l, t) * maxTravel + thumbD;
    const mid = (l + t) * 0.5;

    const leftEdge = clamp(baseMin - pressExpand * mid, 0, maxTravel);
    const rightEdge = clamp(baseMax + pressExpand * (1 - mid), thumbD, innerW);
    const maxAllowedW = Math.min(innerW, thumbD + maxTravel * 0.72);

    if (mid > 0.5 && rightEdge - leftEdge > maxAllowedW) {
      return clamp(rightEdge - maxAllowedW, 0, maxTravel);
    }
    return leftEdge;
  });

  const thumbW = useTransform([lead, trail, pressSpring], (values: number[]) => {
    if (safeStretch === 0) {
      return thumbD;
    }
    const l = clamp(values[0] ?? 0, 0, 1);
    const t = clamp(values[1] ?? 0, 0, 1);
    const p = clamp(values[2] ?? 0, 0, 1);
    const pressExpand = p * thumbD * 0.16 * safeStretch;

    const baseMin = Math.min(l, t) * maxTravel;
    const baseMax = Math.max(l, t) * maxTravel + thumbD;
    const mid = (l + t) * 0.5;

    const leftEdge = clamp(baseMin - pressExpand * mid, 0, maxTravel);
    const rightEdge = clamp(baseMax + pressExpand * (1 - mid), thumbD, innerW);
    const maxAllowedW = Math.min(innerW, thumbD + maxTravel * 0.72);
    return clamp(rightEdge - leftEdge, thumbD, maxAllowedW);
  });

  const thumbScaleY = useTransform(thumbW, (w: number) => {
    if (safeStretch === 0 || prefersReducedMotion) return 1;
    const ratio = w / thumbD;
    return clamp(1 / Math.pow(ratio, 0.32), 0.87, 1.03);
  });

  const visualProgress = useTransform([lead, trail], (values: number[]) =>
    safeStretch === 0
      ? clamp(values[0] ?? 0, 0, 1)
      : clamp(((values[0] ?? 0) + (values[1] ?? 0)) * 0.5, 0, 1),
  );

  const onGlyphOpacity = useTransform(visualProgress, [0.15, 0.75], [0, 0.85]);
  const onGlyphX = useTransform(visualProgress, [0, 1], [-4, 0]);
  const offGlyphOpacity = useTransform(visualProgress, [0.25, 0.85], [0.55, 0]);
  const offGlyphX = useTransform(visualProgress, [0, 1], [0, 4]);

  const hasCustomColor = Boolean(color?.trim());
  const hasCustomOffColor = Boolean(offColor?.trim());
  const customActiveIsLight = isLightColor(color);
  const customOffIsLight = isLightColor(offColor);

  const darkThumbOverlayOpacity = useTransform(visualProgress, (p: number) => {
    if (hasCustomColor) {
      return customActiveIsLight ? p : 0;
    }
    return p;
  });

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startProgress: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const commitValue = useCallback(
    (next: boolean) => {
      if (disabled) return;
      if (!isControlled) {
        setUncontrolledChecked(next);
      }
      if (next !== isChecked) {
        onChange?.(next);
      }
    },
    [disabled, isChecked, isControlled, onChange],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (disabled || event.button !== 0 || dragStateRef.current !== null) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if capture is unsupported or already lost.
      }
      setIsPressed(true);
      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startProgress: isChecked ? 1 : 0,
        moved: false,
      };
    },
    [disabled, isChecked],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const dx = event.clientX - state.startX;
      if (Math.abs(dx) > 5) {
        state.moved = true;
        const nextProgress = clamp(state.startProgress + dx / maxTravel, 0, 1);
        setProgressImmediateOrSpring(nextProgress);
      }
    },
    [maxTravel, setProgressImmediateOrSpring],
  );

  const finishPointerDrag = useCallback(
    (cancelled: boolean, currentTarget: HTMLButtonElement, pointerId: number) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== pointerId) return;
      if (currentTarget.hasPointerCapture(pointerId)) {
        try {
          currentTarget.releasePointerCapture(pointerId);
        } catch {
          // Ignore already released capture.
        }
      }
      dragStateRef.current = null;
      setIsPressed(false);

      if (cancelled) {
        setProgressImmediateOrSpring(isChecked ? 1 : 0);
        return;
      }

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      if (state.moved) {
        const nextChecked = target.get() >= 0.5;
        // Always anchor back to current prop in controlled mode so unaccepted changes rollback.
        setProgressImmediateOrSpring(
          isControlled ? (isChecked ? 1 : 0) : nextChecked ? 1 : 0,
        );
        commitValue(nextChecked);
      } else {
        commitValue(!isChecked);
      }
    },
    [commitValue, isChecked, isControlled, setProgressImmediateOrSpring, target],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      finishPointerDrag(false, event.currentTarget, event.pointerId);
    },
    [finishPointerDrag],
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      finishPointerDrag(true, event.currentTarget, event.pointerId);
    },
    [finishPointerDrag],
  );

  const handleLostPointerCapture = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (dragStateRef.current?.pointerId === event.pointerId) {
        finishPointerDrag(true, event.currentTarget, event.pointerId);
      }
    },
    [finishPointerDrag],
  );

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      // Accept keyboard (Enter/Space) and assistive-tech synthetic activations (detail === 0).
      if (event.detail === 0) {
        commitValue(!isChecked);
      }
    },
    [commitValue, disabled, isChecked],
  );

  const glyphLineHeight = Math.max(9, Math.round(safeHeight * 0.24));
  const glyphCircleSize = Math.max(9, Math.round(safeHeight * 0.24));

  const showDarkThumbOverlay = hasCustomColor ? Boolean(customActiveIsLight) : true;

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {showLabels ? (
        <span
          className={`text-xs font-medium tracking-[0.02em] transition-colors ${
            !isChecked
              ? 'text-neutral-950 dark:text-white'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          {offLabel}
        </span>
      ) : null}

      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={isChecked}
        aria-label={label}
        aria-disabled={disabled}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
        onClick={handleClick}
        className={`relative inline-flex shrink-0 items-center rounded-full p-0 outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-white dark:focus-visible:ring-offset-neutral-950 ${
          disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'
        }`}
        style={{
          width: `${safeWidth}px`,
          height: `${safeHeight}px`,
          touchAction: 'pan-y',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {/* Recessed Tactile Track */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden rounded-full ${
            hasCustomOffColor ? '' : 'bg-neutral-200 dark:bg-neutral-800'
          }`}
          style={{
            ...(hasCustomOffColor ? { backgroundColor: offColor } : undefined),
            boxShadow: `
              inset 0 2px 5px rgba(0, 0, 0, 0.16),
              inset 0 1px 1.5px rgba(0, 0, 0, 0.12),
              inset 0 -1px 1px rgba(255, 255, 255, 0.16)
            `,
          }}
        >
          {/* Active Track Fill Layer */}
          <motion.span
            className={`absolute inset-0 rounded-full ${
              hasCustomColor ? '' : 'bg-neutral-950 dark:bg-white'
            }`}
            style={{
              opacity: visualProgress,
              ...(hasCustomColor ? { backgroundColor: color } : undefined),
            }}
          />

          {/* Subtle Neutral Specular Depth */}
          <span
            className="absolute inset-0 rounded-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(0, 0, 0, 0.1) 0%, rgba(255, 255, 255, 0) 50%, rgba(255, 255, 255, 0.1) 100%)',
            }}
          />

          {safeStroke > 0 ? (
            <span
              className="absolute inset-0 rounded-full"
              style={{
                boxShadow: `inset 0 0 0 ${safeStroke}px rgba(128, 128, 128, 0.24)`,
              }}
            />
          ) : null}

          {/* Active State Glyph (|) */}
          <motion.span
            className={`absolute top-1/2 -translate-y-1/2 rounded-full ${
              hasCustomColor ? '' : 'bg-white/90 dark:bg-neutral-950/85'
            }`}
            style={{
              left: `${Math.round(safeWidth * 0.21)}px`,
              width: '2px',
              height: `${glyphLineHeight}px`,
              opacity: onGlyphOpacity,
              x: onGlyphX,
              ...(hasCustomColor
                ? {
                    backgroundColor: customActiveIsLight
                      ? 'rgba(10, 10, 10, 0.85)'
                      : 'rgba(255, 255, 255, 0.92)',
                  }
                : undefined),
            }}
          />

          {/* Inactive State Glyph (O) */}
          <motion.span
            className={`absolute top-1/2 -translate-y-1/2 rounded-full border-2 ${
              hasCustomOffColor
                ? ''
                : 'border-neutral-600/65 dark:border-neutral-400/70'
            }`}
            style={{
              right: `${Math.round(safeWidth * 0.18)}px`,
              width: `${glyphCircleSize}px`,
              height: `${glyphCircleSize}px`,
              opacity: offGlyphOpacity,
              x: offGlyphX,
              ...(hasCustomOffColor
                ? {
                    borderColor: customOffIsLight
                      ? 'rgba(10, 10, 10, 0.45)'
                      : 'rgba(255, 255, 255, 0.65)',
                  }
                : undefined),
            }}
          />
        </span>

        {/* Raised Liquid Thumb */}
        <span
          aria-hidden="true"
          className="pointer-events-none relative block"
          style={{
            marginLeft: `${pad}px`,
            width: `${innerW}px`,
            height: `${thumbD}px`,
          }}
        >
          <motion.span
            className="absolute top-0 left-0 block overflow-hidden rounded-full"
            style={{
              x: thumbX,
              width: thumbW,
              height: `${thumbD}px`,
              scaleY: thumbScaleY,
              transformOrigin: 'center center',
              background:
                'radial-gradient(125% 125% at 32% 18%, #FFFFFF 0%, #FAFAFA 58%, #ECECEC 100%)',
              boxShadow: `
                0 2px 7px rgba(0, 0, 0, 0.24),
                0 1px 2px rgba(0, 0, 0, 0.16),
                inset 0 1.5px 2px rgba(255, 255, 255, 0.95),
                inset 0 -1.5px 3px rgba(0, 0, 0, 0.08)
              `,
            }}
          >
            {/* Light-fill contrasting obsidian thumb overlay */}
            {showDarkThumbOverlay ? (
              <motion.span
                className={`absolute inset-0 rounded-full ${
                  hasCustomColor ? 'block' : 'hidden dark:block'
                }`}
                style={{
                  opacity: darkThumbOverlayOpacity,
                  background:
                    'radial-gradient(125% 125% at 32% 18%, #262626 0%, #121212 58%, #0A0A0A 100%)',
                  boxShadow:
                    'inset 0 1px 1.5px rgba(255, 255, 255, 0.22), inset 0 -1.5px 3px rgba(0, 0, 0, 0.5)',
                }}
              />
            ) : null}

            <span
              className="absolute inset-x-[18%] top-[7%] h-[30%] rounded-full"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 100%)',
              }}
            />
          </motion.span>
        </span>
      </button>

      {showLabels ? (
        <span
          className={`text-xs font-medium tracking-[0.02em] transition-colors ${
            isChecked
              ? 'text-neutral-950 dark:text-white'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          {onLabel}
        </span>
      ) : null}
    </div>
  );
}
