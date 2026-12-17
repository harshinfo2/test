import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getRestaurantSubscriptionAccess } from "@/lib/subscription";
import type { GuestBootstrapPayload } from "@/lib/types";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";

  if (!token || token.length < 32) {
    const payload: GuestBootstrapPayload = { status: "invalid_token" };
    return NextResponse.json(payload, { status: 200 });
  }

  const admin = getAdminSupabase();

  // Resolve token via qr_tokens first, fallback to tables.qr_token
  let table: {
    id: string;
    restaurant_id: string;
    number: number;
    label: string;
    is_active: boolean;
  } | null = null;

  const { data: qrRow } = await admin
    .from("qr_tokens")
    .select("table_id, is_active")
    .eq("token", token)
    .maybeSingle();

  if (qrRow) {
    if (!qrRow.is_active) {
      const payload: GuestBootstrapPayload = { status: "table_inactive" };
      return NextResponse.json(payload, { status: 200 });
    }
    const { data: tbl } = await admin
      .from("tables")
      .select("id, restaurant_id, number, label, is_active")
      .eq("id", qrRow.table_id)
      .maybeSingle();
    table = tbl ?? null;
  } else {
    const { data: tbl } = await admin
      .from("tables")
      .select("id, restaurant_id, number, label, is_active")
      .eq("qr_token", token)
      .maybeSingle();
    table = tbl ?? null;
  }

  if (!table) {
    const payload: GuestBootstrapPayload = { status: "invalid_token" };
    return NextResponse.json(payload, { status: 200 });
  }

  const [{ data: restaurant }, { data: restSettings }, subscription] =
    await Promise.all([
      admin
        .from("restaurants")
        .select(
          "id, name, slug, logo_url, currency, tax_percent, service_charge_percent, ordering_enabled, timer_visible_to_guest"
        )
        .eq("id", table.restaurant_id)
        .single(),
      admin
        .from("settings")
        .select(
          "currency, tax_percent, service_charge_percent, ordering_enabled, timer_visible_to_guest"
        )
        .eq("restaurant_id", table.restaurant_id)
        .maybeSingle(),
      getRestaurantSubscriptionAccess(table.restaurant_id),
    ]);

  if (!restaurant) {
    const payload: GuestBootstrapPayload = { status: "invalid_token" };
    return NextResponse.json(payload, { status: 200 });
  }

  const mergedRestaurant = {
    ...restaurant,
    currency: restSettings?.currency ?? restaurant.currency,
    tax_percent: restSettings?.tax_percent ?? restaurant.tax_percent,
    service_charge_percent:
      restSettings?.service_charge_percent ?? restaurant.service_charge_percent,
    ordering_enabled: restSettings?.ordering_enabled ?? restaurant.ordering_enabled,
    timer_visible_to_guest:
      restSettings?.timer_visible_to_guest ?? restaurant.timer_visible_to_guest,
  };

  if (subscription.isBlocked) {
    const payload: GuestBootstrapPayload = {
      status: "subscription_inactive",
      restaurant: mergedRestaurant,
      table: { id: table.id, number: table.number, label: table.label },
    };
    return NextResponse.json(payload, { status: 200 });
  }

  if (!table.is_active) {
    const payload: GuestBootstrapPayload = {
      status: "table_inactive",
      restaurant: mergedRestaurant,
      table: { id: table.id, number: table.number, label: table.label },
    };
    return NextResponse.json(payload, { status: 200 });
  }

  const [{ data: categories }, { data: items }, { data: options }, { data: session }] =
    await Promise.all([
      admin
        .from("menu_categories")
        .select("id, restaurant_id, name, sort_order, is_visible, default_prep_minutes")
        .eq("restaurant_id", restaurant.id)
        .eq("is_visible", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("menu_items")
        .select(
          "id, restaurant_id, category_id, name, description, price_paise, photo_url, is_veg, spice_level, allergens, prep_minutes, is_available, sort_order"
        )
        .eq("restaurant_id", restaurant.id)
        .eq("is_available", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("item_options")
        .select("id, restaurant_id, item_id, name, price_paise")
        .eq("restaurant_id", restaurant.id),
      admin
        .from("table_sessions")
        .select("id, restaurant_id, table_id, started_at, closed_at")
        .eq("table_id", table.id)
        .is("closed_at", null)
        .maybeSingle(),
    ]);

  const visibleCategoryIds = new Set((categories ?? []).map((c) => c.id));
  const optionsByItem = new Map<string, typeof options>();
  for (const opt of options ?? []) {
    const arr = optionsByItem.get(opt.item_id) ?? [];
    arr.push(opt);
    optionsByItem.set(opt.item_id, arr);
  }

  const enrichedItems = (items ?? [])
    .filter((item) => visibleCategoryIds.has(item.category_id))
    .map((item) => ({
      ...item,
      item_options: optionsByItem.get(item.id) ?? [],
    }));

  let orders: unknown[] = [];
  let payments: unknown[] = [];

  if (session) {
    const [{ data: sessionOrders }, { data: sessionPayments }] = await Promise.all([
      admin
        .from("orders")
        .select(
          "id, restaurant_id, table_session_id, table_id, order_number, status, notes, subtotal_paise, tax_paise, service_charge_paise, total_paise, created_at, promised_at, timer_paused, timer_remaining_seconds, cancel_reason, order_items(*)"
        )
        .eq("table_session_id", session.id)
        .eq("table_id", table.id)
        .order("created_at", { ascending: false }),
      admin
        .from("payments")
        .select(
          "id, restaurant_id, table_session_id, order_id, method, amount_paise, status, provider_reference, created_at"
        )
        .eq("table_session_id", session.id)
        .order("created_at", { ascending: false }),
    ]);

    orders = sessionOrders ?? [];
    payments = sessionPayments ?? [];
  }

  const [{ data: calls }, { data: helpReqs }] = await Promise.all([
    admin
      .from("staff_calls")
      .select("id, restaurant_id, table_id, table_session_id, type, status, created_at")
      .eq("table_id", table.id)
      .eq("status", "open")
      .order("created_at", { ascending: false }),
    admin
      .from("help_requests")
      .select(
        "id, restaurant_id, table_id, table_session_id, category, message, status, created_at"
      )
      .eq("table_id", table.id)
      .eq("status", "open")
      .order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    status: "ok",
    restaurant: mergedRestaurant,
    table: { id: table.id, number: table.number, label: table.label },
    categories: categories ?? [],
    items: enrichedItems,
    session: session ?? null,
    orders,
    openCalls: calls ?? [],
    openHelpRequests: helpReqs ?? [],
    payments,
  });
}
