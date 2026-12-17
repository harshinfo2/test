import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Restaurant, StaffRole } from "@/lib/types";

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
  }

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component; cookie writes are handled in routes.
        }
      },
    },
  });
}

export interface StaffContext {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  restaurantId: string;
  role: StaffRole;
  fullName: string;
  restaurant: Restaurant;
}

export async function getStaffContext(
  preferredRestaurantId?: string | null
): Promise<StaffContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  let query = supabase
    .from("staff")
    .select("id, restaurant_id, role, full_name, email, restaurants(*)")
    .eq("user_id", user.id);

  if (preferredRestaurantId) {
    query = query.eq("restaurant_id", preferredRestaurantId);
  }

  const { data: rows } = await query.limit(1);
  const row = rows?.[0];
  if (!row || !row.restaurants) return null;

  const restaurant = Array.isArray(row.restaurants)
    ? (row.restaurants[0] as Restaurant)
    : (row.restaurants as Restaurant);

  return {
    supabase,
    userId: user.id,
    email: user.email ?? row.email ?? "",
    restaurantId: row.restaurant_id,
    role: row.role as StaffRole,
    fullName: row.full_name || user.email || "Staff",
    restaurant,
  };
}

export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const configured = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(email.trim().toLowerCase());
}
