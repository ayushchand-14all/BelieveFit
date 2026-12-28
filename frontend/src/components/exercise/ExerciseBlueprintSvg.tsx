import React from 'react';
import type { SupportedExerciseId } from '../../lib/exercise-analysis/exercises/types';

interface ExerciseBlueprintSvgProps {
  exerciseId: SupportedExerciseId;
  className?: string;
}

/**
 * Clean architectural biomechanical diagrams used for exercises without photographic assets.
 * Preserves BelieveFit's dark navy + cyan/purple aesthetic without fake placeholder boxes.
 */
export const ExerciseBlueprintSvg: React.FC<ExerciseBlueprintSvgProps> = ({
  exerciseId,
  className = 'h-full w-full',
}) => {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#0d1526] via-[#0a101d] to-[#131a2f] ${className}`}
    >
      <svg
        viewBox="0 0 320 240"
        className="h-full w-full"
        aria-hidden="true"
        fill="none"
      >
        <defs>
          <pattern id={`grid-${exerciseId}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              stroke="rgba(148,163,184,0.08)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="320" height="240" fill={`url(#grid-${exerciseId})`} />
        <line x1="28" y1="196" x2="292" y2="196" stroke="rgba(148,163,184,0.22)" strokeWidth="1.5" />

        {exerciseId === 'sit-up' && (
          <g>
            {/* Reference angle arc */}
            <path
              d="M 156 178 A 30 30 0 0 0 132 158"
              stroke="#a78bfa"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <text x="148" y="144" fill="#a78bfa" fontSize="11" fontFamily="JetBrains Mono, monospace">
              72°
            </text>
            {/* Skeleton */}
            <line x1="94" y1="112" x2="152" y2="178" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="152" y1="178" x2="210" y2="128" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="210" y1="128" x2="246" y2="192" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="94" y1="112" x2="132" y2="128" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="80" cy="96" r="10" stroke="#4cc9f0" strokeWidth="2.5" />
            {[
              [94, 112],
              [152, 178],
              [210, 128],
              [246, 192],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="5" fill="#090d16" stroke="#6ee787" strokeWidth="2.2" />
            ))}
          </g>
        )}

        {exerciseId === 'bench-press' && (
          <g>
            {/* Bench outline */}
            <rect x="78" y="148" width="164" height="10" rx="3" fill="rgba(148,163,184,0.16)" />
            <line x1="100" y1="158" x2="100" y2="196" stroke="rgba(148,163,184,0.28)" strokeWidth="3" />
            <line x1="220" y1="158" x2="220" y2="196" stroke="rgba(148,163,184,0.28)" strokeWidth="3" />
            {/* Bar reference */}
            <line x1="66" y1="68" x2="254" y2="68" stroke="rgba(167,139,250,0.65)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="118" cy="68" r="11" fill="#0d1526" stroke="#a78bfa" strokeWidth="2" />
            <circle cx="202" cy="68" r="11" fill="#0d1526" stroke="#a78bfa" strokeWidth="2" />
            {/* Arms symmetric */}
            <line x1="126" y1="142" x2="118" y2="106" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="118" y1="106" x2="118" y2="68" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="194" y1="142" x2="202" y2="106" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="202" y1="106" x2="202" y2="68" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="126" y1="142" x2="194" y2="142" stroke="#4cc9f0" strokeWidth="3" />
            {[
              [126, 142],
              [194, 142],
              [118, 106],
              [202, 106],
              [118, 68],
              [202, 68],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="4.5" fill="#090d16" stroke="#fbbf24" strokeWidth="2" />
            ))}
          </g>
        )}

        {exerciseId === 'front-lever-raise' && (
          <g>
            {/* Pull-up bar */}
            <line x1="78" y1="42" x2="132" y2="42" stroke="rgba(148,163,184,0.45)" strokeWidth="4" strokeLinecap="round" />
            {/* Dashed horizontal lever guide */}
            <line x1="88" y1="114" x2="264" y2="114" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="4 4" />
            <text x="192" y="99" fill="#a78bfa" fontSize="11" fontFamily="JetBrains Mono, monospace">
              0° LINE
            </text>
            {/* Skeleton */}
            <line x1="104" y1="42" x2="104" y2="114" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="104" y1="114" x2="176" y2="114" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="176" y1="114" x2="252" y2="114" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <circle cx="88" cy="108" r="9" stroke="#4cc9f0" strokeWidth="2.5" />
            {[
              [104, 42],
              [104, 114],
              [176, 114],
              [220, 114],
              [252, 114],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="4.5" fill="#090d16" stroke="#6ee787" strokeWidth="2" />
            ))}
          </g>
        )}

        {exerciseId === 'l-sit' && (
          <g>
            {/* Parallettes */}
            <rect x="92" y="166" width="52" height="6" rx="2" fill="rgba(148,163,184,0.35)" />
            <line x1="100" y1="172" x2="100" y2="196" stroke="rgba(148,163,184,0.28)" strokeWidth="2.5" />
            <line x1="136" y1="172" x2="136" y2="196" stroke="rgba(148,163,184,0.28)" strokeWidth="2.5" />
            {/* 90 degree angle indicator */}
            <path d="M 118 118 L 138 118 L 138 138" stroke="#a78bfa" strokeWidth="1.5" />
            <text x="145" y="114" fill="#a78bfa" fontSize="11" fontFamily="JetBrains Mono, monospace">
              90°
            </text>
            {/* Skeleton */}
            <circle cx="118" cy="60" r="10" stroke="#4cc9f0" strokeWidth="2.5" />
            <line x1="118" y1="74" x2="118" y2="138" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            <line x1="118" y1="90" x2="118" y2="166" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="118" y1="138" x2="232" y2="138" stroke="#4cc9f0" strokeWidth="3" strokeLinecap="round" />
            {[
              [118, 76],
              [118, 138],
              [178, 138],
              [232, 138],
              [118, 166],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="4.5" fill="#090d16" stroke="#6ee787" strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};
