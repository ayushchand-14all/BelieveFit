import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'default' | 'flame';
  showWordmark?: boolean;
  asHeading?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    box: 'h-7 w-7 rounded-lg p-1',
    flameBox: 'h-9 w-11 rounded-xl p-1.5',
    text: 'text-xl',
    flameText: 'text-2xl',
  },
  md: {
    box: 'h-9 w-9 rounded-xl p-1',
    flameBox: 'h-11 w-13 rounded-xl p-1.5',
    text: 'text-2xl',
    flameText: 'text-3xl',
  },
  lg: {
    box: 'h-11 w-11 rounded-xl p-1.5',
    flameBox: 'h-13 w-16 rounded-2xl p-2',
    text: 'text-3xl',
    flameText: 'text-4xl',
  },
  xl: {
    box: 'h-12 w-12 rounded-xl p-1.5',
    flameBox: 'h-14 w-16 sm:h-[62px] sm:w-[74px] rounded-2xl p-2',
    text: 'text-4xl',
    flameText: 'text-4xl sm:text-5xl md:text-[3.35rem]',
  },
} as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'default',
  showWordmark = true,
  asHeading = false,
  className = '',
}) => {
  const styles = SIZE_STYLES[size];
  const isFlame = variant === 'flame';

  const emblemContainerClasses = isFlame
    ? `relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#140a08] ring-1 ring-orange-500/55 shadow-[0_0_28px_rgba(255,90,31,0.36)] ${styles.flameBox}`
    : `relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#090d16] ring-1 ring-cyan-400/30 shadow-[0_0_14px_rgba(76,201,240,0.16)] ${styles.box}`;

  const emblemImageClasses = isFlame
    ? 'h-full w-full object-contain drop-shadow-[0_0_8px_rgba(255,140,60,0.45)]'
    : 'h-full w-full object-contain';

  const wordmarkClasses = isFlame
    ? `font-brand-script bf-flame-text font-normal leading-tight tracking-normal pr-1.5 whitespace-nowrap ${styles.flameText}`
    : `font-display font-bold tracking-wide leading-none whitespace-nowrap ${styles.text}`;

  return (
    <span className={`inline-flex items-center ${isFlame ? 'gap-3.5 sm:gap-4' : 'gap-2.5'} shrink-0 ${className}`.trim()}>
      <span className={emblemContainerClasses}>
        <img
          src="/logo.png"
          alt={showWordmark ? '' : 'BelieveFit'}
          aria-hidden={showWordmark || undefined}
          className={emblemImageClasses}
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
