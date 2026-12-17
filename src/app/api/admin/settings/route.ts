import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastRealtime } from "@/lib/supabase/admin";

export async function PATCH(req: NextRequest) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const body = (await req.json()) as {
    name?: string;
    logo_url?: string | null;
    currency?: string;
    tax_percent?: number;
    service_charge_percent?: number;
    ordering_enabled?: boolean;
    timer_visible_to_guest?: boolean;
    default_prep_minutes?: number;
  };

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim().slice(0, 120);
  }
  if (body.logo_url !== undefined) {
    patch.logo_url = body.logo_url?.trim() || null;
  }
  if (typeof body.currency === "string" && body.currency.trim()) {
    patch.currency = body.currency.trim().toUpperCase().slice(0, 6);
  }
  if (typeof body.tax_percent === "number" && body.tax_percent >= 0 && body.tax_percent <= 100) {
    patch.tax_percent = Number(body.tax_percent.toFixed(2));
  }
  if (
    typeof body.service_charge_percent === "number" &&
    body.service_charge_percent >= 0 &&
    body.service_charge_percent <= 100
  ) {
    patch.service_charge_percent = Number(body.service_charge_percent.toFixed(2));
  }
  if (typeof body.ordering_enabled === "boolean") {
    patch.ordering_enabled = body.ordering_enabled;
  }
  if (typeof body.timer_visible_to_guest === "boolean") {
    patch.timer_visible_to_guest = body.timer_visible_to_guest;
  }
  if (
    typeof body.default_prep_minutes === "number" &&
    body.default_prep_minutes >= 1 &&
    body.default_prep_minutes <= 180
  ) {
    patch.default_prep_minutes = Math.trunc(body.default_prep_minutes);
  }

  const { data, error } = await staff.supabase
    .from("restaurants")
    .update(patch)
    .eq("id", staff.restaurantId)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to update settings." }, { status: 400 });
  }

  await staff.supabase
    .from("settings")
    .upsert(
      {
        restaurant_id: staff.restaurantId,
        currency: data.currency,
        tax_percent: data.tax_percent,
        service_charge_percent: data.service_charge_percent,
        ordering_enabled: data.ordering_enabled,
        timer_visible_to_guest: data.timer_visible_to_guest,
        default_prep_minutes: data.default_prep_minutes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "restaurant_id" }
    );

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    restaurantId: staff.restaurantId,
  });

  return NextResponse.json({ restaurant: data });
}

