import { NextResponse } from "next/server";
import { getStaffContext, type StaffContext } from "@/lib/supabase/server";
import { getRestaurantSubscriptionAccess } from "@/lib/subscription";
import type { StaffRole, SubscriptionAccessInfo } from "@/lib/types";

export async function requireStaffRole(
  allowedRoles: StaffRole[],
  options?: { allowWhenBlocked?: boolean }
): Promise<
  | { staff: StaffContext; subscription: SubscriptionAccessInfo; error?: never }
  | { staff?: never; subscription?: never; error: NextResponse }
> {
  const staff = await getStaffContext();
  if (!staff) {
    return {
      error: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(staff.role)) {
    return {
      error: NextResponse.json(
        { error: "Insufficient role permissions." },
        { status: 403 }
      ),
    };
  }

  const subscription = await getRestaurantSubscriptionAccess(staff.restaurantId);
  if (subscription.isBlocked && !options?.allowWhenBlocked) {
    return {
      error: NextResponse.json(
        {
          error:
            subscription.blockReason ||
            "Your subscription is inactive. Feature is blocked.",
          subscriptionBlocked: true,
        },
        { status: 403 }
      ),
    };
  }

  return { staff, subscription };
}
