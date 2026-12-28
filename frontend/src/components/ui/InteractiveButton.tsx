import React, { useState } from 'react';
import { motion } from 'framer-motion';

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface InteractiveButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  children: React.ReactNode;
}

/**
 * Tactile athletic button with smooth hover sheen sweep,
 * radial click ripple burst, and crisp spring press compression.
 */
export const InteractiveButton: React.FC<InteractiveButtonProps> = ({
  variant = 'primary',
  children,
  className = '',
  onClick,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.4;
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;
    const id = Date.now() + Math.random();

    setRipples((prev) => [...prev.slice(-2), { id, x, y, size }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 520);

    onClick?.(e);
  };

  const baseStyles =
    variant === 'primary'
      ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 shadow-[0_6px_22px_-8px_rgba(76,201,240,0.65)] hover:shadow-[0_10px_28px_-6px_rgba(76,201,240,0.8)]'
      : variant === 'secondary'
        ? 'border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-900 dark:text-slate-100 hover:border-cyan-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/80'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60';

  return (
    <motion.button
      type={type}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.965 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      onClick={handleClick}
      className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap disabled:opacity-60 disabled:pointer-events-none ${baseStyles} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {/* Hover specular sheen sweep */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-24 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 transition-all duration-500 ease-out group-hover:left-[120%] group-hover:opacity-100"
      />

      {/* Radial click ripple feedback */}
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full bg-white/40 animate-bf-ripple"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
        />
      ))}

      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
};
