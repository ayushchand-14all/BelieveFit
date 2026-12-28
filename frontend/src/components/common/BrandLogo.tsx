import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  asHeading?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    box: 'h-7 w-7 rounded-lg p-1',
    text: 'text-xl',
  },
  md: {
    box: 'h-9 w-9 rounded-xl p-1',
    text: 'text-2xl',
  },
  lg: {
    box: 'h-11 w-11 rounded-xl p-1.5',
    text: 'text-3xl',
  },
} as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showWordmark = true,
  asHeading = false,
  className = '',
}) => {
  const styles = SIZE_STYLES[size];
  const wordmarkClasses = `font-display font-bold tracking-wide leading-none whitespace-nowrap ${styles.text}`;

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`.trim()}>
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#090d16] ring-1 ring-cyan-400/30 shadow-[0_0_14px_rgba(76,201,240,0.16)] ${styles.box}`}
      >
        <img
          src="/logo.png"
          alt={showWordmark ? '' : 'BelieveFit'}
          aria-hidden={showWordmark || undefined}
          className="h-full w-full object-contain"
        />
      </span>
      {showWordmark &&
        (asHeading ? (
          <h1 className={wordmarkClasses}>BelieveFit</h1>
        ) : (
          <span className={wordmarkClasses}>BelieveFit</span>
        ))}
    </span>
  );
};
