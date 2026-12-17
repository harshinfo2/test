import { NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";

export async function GET() {
  const auth = await requireStaffRole(["owner", "manager"], {
    allowWhenBlocked: true,
  });
  if (auth.error) return auth.error;
  const { staff, subscription } = auth;

  const [
    { data: tables },
    { data: categories },
    { data: items },
    { data: options },
    { data: orders },
    { data: openSessions },
    { data: calls },
    { data: helpRequests },
    { data: team },
  ] = await Promise.all([
    staff.supabase
      .from("tables")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .order("number", { ascending: true }),
    staff.supabase
      .from("menu_categories")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .order("sort_order", { ascending: true }),
    staff.supabase
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .order("sort_order", { ascending: true }),
    staff.supabase
      .from("item_options")
      .select("*")
      .eq("restaurant_id", staff.restaurantId),
    staff.supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("restaurant_id", staff.restaurantId)
      .order("created_at", { ascending: false })
      .limit(200),
    staff.supabase
      .from("table_sessions")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .is("closed_at", null),
    staff.supabase
      .from("staff_calls")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .order("created_at", { ascending: false })
      .limit(100),
    staff.supabase
      .from("help_requests")
      .select("*")
      .eq("restaurant_id", staff.restaurantId)
      .order("created_at", { ascending: false })
      .limit(100),
    staff.supabase
      .from("staff")
      .select("id, restaurant_id, user_id, role, full_name, email, created_at")
      .eq("restaurant_id", staff.restaurantId)
      .order("created_at", { ascending: true }),
  ]);

  const optionsByItem = new Map<string, typeof options>();
  for (const opt of options ?? []) {
    const arr = optionsByItem.get(opt.item_id) ?? [];
    arr.push(opt);
    optionsByItem.set(opt.item_id, arr);
  }

  const enrichedItems = (items ?? []).map((it) => ({
    ...it,
    item_options: optionsByItem.get(it.id) ?? [],
  }));

  const tableMap = new Map((tables ?? []).map((t) => [t.id, t]));
  const mapTableRef = (tableId: string) =>
    tableMap.get(tableId)
      ? {
          id: tableMap.get(tableId)!.id,
          number: tableMap.get(tableId)!.number,
          label: tableMap.get(tableId)!.label,
        }
      : undefined;

  return NextResponse.json({
    restaurant: staff.restaurant,
    subscription,
    role: staff.role,
    tables: tables ?? [],
    categories: categories ?? [],
    items: enrichedItems,
    orders: (orders ?? []).map((o) => ({ ...o, table: mapTableRef(o.table_id) })),
    openSessions: openSessions ?? [],
    calls: (calls ?? []).map((c) => ({ ...c, table: mapTableRef(c.table_id) })),
    helpRequests: (helpRequests ?? []).map((h) => ({
      ...h,
      table: mapTableRef(h.table_id),
    })),
    team: team ?? [],
  });
}
