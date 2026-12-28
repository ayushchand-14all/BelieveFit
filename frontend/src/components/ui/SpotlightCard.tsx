import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  interactive?: boolean;
  onClick?: () => void;
  as?: 'div' | 'article' | 'section';
}

/**
 * Linear/Raycast-inspired card surface with cursor-tracking border spotlight
 * and subtle spring hover elevation. Respects prefers-reduced-motion automatically
 * via MotionConfig reducedMotion="user".
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(76, 201, 240, 0.24)',
  interactive = true,
  onClick,
  as = 'div',
}) => {
  const ref = useRef<HTMLElement | null>(null);
  const [coords, setCoords] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
  };

  const handleMouseLeave = () => {
    setCoords((prev) => ({ ...prev, visible: false }));
  };

  const MotionTag = as === 'article' ? motion.article : as === 'section' ? motion.section : motion.div;

  if (onClick) {
    return (
      <motion.button
        type="button"
        ref={ref as React.RefObject<HTMLButtonElement>}
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileHover={interactive ? { y: -2 } : undefined}
        whileTap={interactive ? { scale: 0.99 } : undefined}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className={`relative overflow-hidden text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] transition-colors hover:border-cyan-500/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${className}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: coords.visible ? 1 : 0,
            background: `radial-gradient(280px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}, transparent 72%)`,
          }}
        />
        <div className="relative z-10 h-full w-full">{children}</div>
      </motion.button>
    );
  }

  return (
    <MotionTag
      ref={ref as React.RefObject<HTMLDivElement>}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={interactive ? { y: -2 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={`relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] transition-colors hover:border-slate-300 dark:hover:border-cyan-500/30 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: coords.visible ? 1 : 0,
          background: `radial-gradient(280px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}, transparent 72%)`,
        }}
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </MotionTag>
  );
};
