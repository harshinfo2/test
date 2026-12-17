import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Enforces a rolling-window order rate limit per table using Postgres
 * (serverless-safe across Vercel instances). Default: max 10 orders in 10 minutes.
 */
export async function checkTableOrderRateLimit(
  tableId: string,
  maxOrders = 10,
  windowMinutes = 10
): Promise<{ allowed: boolean; count: number }> {
  const admin = getAdminSupabase();
  const windowStart = new Date(
    Date.now() - windowMinutes * 60 * 1000
  ).toISOString();

  const { count, error } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("table_id", tableId)
    .gte("created_at", windowStart);

  if (error) {
    console.error("Rate limit check error:", error);
    return { allowed: true, count: 0 };
  }

  const currentCount = count ?? 0;
  return {
    allowed: currentCount < maxOrders,
    count: currentCount,
  };
}

