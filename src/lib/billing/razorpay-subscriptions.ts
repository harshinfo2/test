/**
 * Phase-2 Razorpay Subscription Billing Hook
 * ------------------------------------------
 * Currently, subscription statuses ('trial', 'active', 'overdue', 'expired', 'suspended')
 * are stored in Postgres (`public.subscriptions`) and managed manually from the
 * Master Admin Panel (/platform).
 *
 * When enabling automated Razorpay recurring billing in Phase 2:
 * 1. Create corresponding Razorpay Plans and store `provider_subscription_id` on `public.subscriptions`.
 * 2. Call `createRazorpaySubscription()` when a restaurant upgrades/renews.
 * 3. Handle `subscription.activated`, `subscription.charged`, `subscription.halted`,
 *    and `subscription.cancelled` in a verified webhook endpoint to update `public.subscriptions`.
 */

export interface Phase2SubscriptionCheckoutResult {
  enabled: boolean;
  message: string;
}

export async function createRazorpaySubscriptionHook(): Promise<Phase2SubscriptionCheckoutResult> {
  return {
    enabled: false,
    message:
      "Automated Razorpay subscription billing is a Phase-2 feature. Subscriptions are currently managed by the platform owner.",
  };
}
