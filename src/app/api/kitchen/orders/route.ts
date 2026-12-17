import { NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";

export async function GET() {
  const auth = await requireStaffRole(["owner", "manager", "kitchen"], {
    allowWhenBlocked: true,
  });
  if (auth.error) return auth.error;
  const { staff, subscription } = auth;

  if (subscription.isBlocked) {
    return NextResponse.json({
      restaurant: staff.restaurant,
      role: staff.role,
      subscription,
      orders: [],
      calls: [],
      helpRequests: [],
    });
  }

  const [{ data: tables }, { data: orders }, { data: calls }, { data: helpRequests }] =
    await Promise.all([
      staff.supabase
        .from("tables")
        .select("id, number, label")
        .eq("restaurant_id", staff.restaurantId),
      staff.supabase
        .from("orders")
        .select("*, order_items(*)")
        .eq("restaurant_id", staff.restaurantId)
        .in("status", ["received", "accepted", "preparing", "ready"])
        .order("created_at", { ascending: true }),
      staff.supabase
        .from("staff_calls")
        .select("*")
        .eq("restaurant_id", staff.restaurantId)
        .eq("status", "open")
        .order("created_at", { ascending: true }),
      staff.supabase
        .from("help_requests")
        .select("*")
        .eq("restaurant_id", staff.restaurantId)
        .eq("status", "open")
        .order("created_at", { ascending: true }),
    ]);

  const tableMap = new Map((tables ?? []).map((t) => [t.id, t]));

  return NextResponse.json({
    restaurant: staff.restaurant,
    role: staff.role,
    subscription,
    orders: (orders ?? []).map((o) => ({
      ...o,
      table: tableMap.get(o.table_id),
    })),
    calls: (calls ?? []).map((c) => ({
      ...c,
      table: tableMap.get(c.table_id),
    })),
    helpRequests: (helpRequests ?? []).map((h) => ({
      ...h,
      table: tableMap.get(h.table_id),
    })),
  });
}
