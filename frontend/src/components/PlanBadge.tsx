import React, { useState } from 'react';
import { Check, Crown, Sparkles, X } from 'lucide-react';
import { usePlanTier } from '../hooks/usePlanTier';

export interface PlanBadgeProps {
  compact?: boolean;
}

const PRO_PERKS = [
  'Unlimited compressed Personal Best form clips across every exercise',
  'Weekly personalized Gemini AI training plans & periodized progressions',
  'Priority high-resolution video analysis & cloud history export',
  'Multi-device push reminder sync & streak protection',
];

/**
 * Non-intrusive subscription badge + "BelieveFit Pro (Coming Soon)" preview modal.
 * Does NOT lock out any core features during beta testing.
 */
export const PlanBadge: React.FC<PlanBadgeProps> = ({ compact = false }) => {
  const { tier, isPro, startRazorpayUpgrade, startStripeUpgrade } = usePlanTier();
  const [open, setOpen] = useState(false);
  const [hookMessage, setHookMessage] = useState<string | null>(null);

  const handlePreviewCheckout = async (provider: 'razorpay' | 'stripe') => {
    const res =
      provider === 'razorpay' ? await startRazorpayUpgrade() : await startStripeUpgrade();
    setHookMessage(res.message);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setHookMessage(null);
          setOpen(true);
        }}
        data-testid="plan-badge"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
          isPro
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-[#fbbf24] hover:bg-amber-500/20'
            : 'border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-[#4cc9f0]'
        }`}
      >
        {isPro ? (
          <Crown className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Sparkles className="h-3 w-3 text-cyan-500 dark:text-[#4cc9f0]" aria-hidden="true" />
        )}
        {compact ? tier.toUpperCase() : isPro ? 'Pro Plan' : 'Free Beta'}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pro-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-cyan-500/30 bg-white dark:bg-[#0f1625] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-[#fbbf24]">
                  <Crown className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-[#4cc9f0]">
                    Current Tier: {tier.toUpperCase()}
                  </p>
                  <h2
                    id="pro-modal-title"
                    className="font-display text-2xl font-bold text-slate-900 dark:text-white"
                  >
                    BelieveFit Pro (Coming Soon)
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close plan preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              All core coaching, live form tracking, Personal Best metrics, and AI Coach previews
              are unlocked for hostel beta testers. Pro upgrades will be optional when launched:
            </p>

            <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
              {PRO_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2">
                  <Check
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#6ee787] mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handlePreviewCheckout('razorpay')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors"
              >
                Razorpay (Coming Soon)
              </button>
              <button
                type="button"
                onClick={() => void handlePreviewCheckout('stripe')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors"
              >
                Stripe (Coming Soon)
              </button>
            </div>

            {hookMessage && (
              <p
                role="status"
                className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-900 dark:text-cyan-100"
              >
                {hookMessage}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
              >
                Keep Training Free
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
