import { getAdminSupabase } from "@/lib/supabase/admin";
import type {
  Subscription,
  SubscriptionAccessInfo,
  SubscriptionPlan,
  SubscriptionStatus,
} from "@/lib/types";

/**
 * Centralized subscription evaluation used across guest, kitchen, admin,
 * and platform endpoints.
 */
export function evaluateSubscriptionAccess(params: {
  isSuspended?: boolean;
  subscription: (Subscription & { subscription_plans?: SubscriptionPlan | null }) | null;
}): SubscriptionAccessInfo {
  const { isSuspended = false, subscription } = params;

  if (isSuspended) {
    return {
      isActive: false,
      isBlocked: true,
      isOverdue: false,
      status: "suspended",
      planId: subscription?.plan_id ?? null,
      planName: subscription?.subscription_plans?.name ?? "Suspended",
      monthlyPricePaise: subscription?.subscription_plans?.monthly_price_paise ?? 0,
      maxTables: subscription?.subscription_plans?.max_tables ?? 0,
      maxStaff: subscription?.subscription_plans?.max_staff ?? 0,
      features: Array.isArray(subscription?.subscription_plans?.features)
        ? subscription!.subscription_plans!.features
        : [],
      startedAt: subscription?.started_at ?? null,
      renewAt: subscription?.renew_at ?? null,
      blockReason:
        "This restaurant account has been suspended by the platform administrator.",
    };
  }

  if (!subscription) {
    return {
      isActive: false,
      isBlocked: true,
      isOverdue: false,
      status: "none",
      planId: null,
      planName: "No Plan",
      monthlyPricePaise: 0,
      maxTables: 0,
      maxStaff: 0,
      features: [],
      startedAt: null,
      renewAt: null,
      blockReason:
        "No active subscription plan is assigned to this restaurant yet.",
    };
  }

  const status = subscription.status as SubscriptionStatus;
  const plan = subscription.subscription_plans ?? null;
  const isBlocked = status === "expired" || status === "suspended";
  const isOverdue = status === "overdue";

  let blockReason: string | null = null;
  if (status === "expired") {
    blockReason =
      "Your subscription has expired. Please renew your plan with the platform administrator to restore ordering and management features.";
  } else if (status === "suspended") {
    blockReason =
      "Your subscription is currently suspended. Contact the platform administrator for assistance.";
  }

  return {
    isActive: !isBlocked,
    isBlocked,
    isOverdue,
    status,
    planId: subscription.plan_id,
    planName: plan?.name ?? "Standard",
    monthlyPricePaise: plan?.monthly_price_paise ?? 0,
    maxTables: plan?.max_tables ?? 10,
    maxStaff: plan?.max_staff ?? 5,
    features: Array.isArray(plan?.features) ? plan.features : [],
    startedAt: subscription.started_at,
    renewAt: subscription.renew_at,
    blockReason,
  };
}

export async function getRestaurantSubscriptionAccess(
  restaurantId: string
): Promise<SubscriptionAccessInfo> {
  const admin = getAdminSupabase();

  const [{ data: restaurant }, { data: sub }] = await Promise.all([
    admin
      .from("restaurants")
      .select("id, is_suspended")
      .eq("id", restaurantId)
      .maybeSingle(),
    admin
      .from("subscriptions")
      .select("*, subscription_plans(*)")
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
  ]);

  return evaluateSubscriptionAccess({
    isSuspended: Boolean(restaurant?.is_suspended),
    subscription: (sub as (Subscription & { subscription_plans?: SubscriptionPlan | null }) | null) ?? null,
  });
}

