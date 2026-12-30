import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/storage/supabaseClient';
import { getSupabaseAuthUser } from '../services/workoutHistory';

export type SubscriptionTier = 'free' | 'pro';

export interface PlanTierState {
  tier: SubscriptionTier;
  isPro: boolean;
  loading: boolean;
  refreshTier: () => Promise<void>;
  /** Placeholder hook for future Razorpay checkout integration. */
  startRazorpayUpgrade: () => Promise<{ status: 'coming-soon'; message: string }>;
  /** Placeholder hook for future Stripe checkout integration. */
  startStripeUpgrade: () => Promise<{ status: 'coming-soon'; message: string }>;
}

/**
 * Reads `profiles.subscription_tier` ('free' | 'pro', defaulting to 'free').
 * Non-blocking during hostel beta testing: zero core features are locked behind Pro.
 */
export function usePlanTier(): PlanTierState {
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [loading, setLoading] = useState<boolean>(true);

  const refreshTier = useCallback(async () => {
    const client = getSupabaseClient();
    const user = await getSupabaseAuthUser();
    if (!client || !user) {
      setTier('free');
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await client
        .from('profiles')
        .select('subscription_tier')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data?.subscription_tier === 'pro') {
        setTier('pro');
      } else {
        setTier('free');
      }
    } catch {
      setTier('free');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTier();
  }, [refreshTier]);

  const startRazorpayUpgrade = useCallback(async () => {
    // INTEGRATION HOOK: Call your backend to create a Razorpay order, then open Razorpay Checkout.
    return {
      status: 'coming-soon' as const,
      message: 'Razorpay checkout for BelieveFit Pro is coming soon — all beta features remain free!',
    };
  }, []);

  const startStripeUpgrade = useCallback(async () => {
    // INTEGRATION HOOK: Call your backend to create a Stripe Checkout Session and redirect.
    return {
      status: 'coming-soon' as const,
      message: 'Stripe checkout for BelieveFit Pro is coming soon — all beta features remain free!',
    };
  }, []);

  return {
    tier,
    isPro: tier === 'pro',
    loading,
    refreshTier,
    startRazorpayUpgrade,
    startStripeUpgrade,
  };
}
