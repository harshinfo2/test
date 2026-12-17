import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastRealtime } from "@/lib/supabase/admin";
import type { SpiceLevel } from "@/lib/types";

interface OptionInput {
  name: string;
  price_paise: number;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id } = await context.params;
  const body = (await req.json()) as {
    category_id?: string;
    name?: string;
    description?: string;
    price_paise?: number;
    photo_url?: string | null;
    is_veg?: boolean;
    spice_level?: SpiceLevel;
    allergens?: string;
    prep_minutes?: number | null;
    is_available?: boolean;
    sort_order?: number;
    options?: OptionInput[];
  };

  const patch: Record<string, unknown> = {};
  if (typeof body.category_id === "string") patch.category_id = body.category_id;
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim().slice(0, 120);
  }
  if (typeof body.description === "string") {
    patch.description = body.description.trim().slice(0, 500);
  }
  if (typeof body.price_paise === "number" && body.price_paise >= 0) {
    patch.price_paise = Math.trunc(body.price_paise);
  }
  if (body.photo_url !== undefined) {
    patch.photo_url = body.photo_url?.trim() || "/menu-placeholder.svg";
  }
  if (typeof body.is_veg === "boolean") patch.is_veg = body.is_veg;
  if (body.spice_level && ["none", "mild", "medium", "hot"].includes(body.spice_level)) {
    patch.spice_level = body.spice_level;
  }
  if (typeof body.allergens === "string") {
    patch.allergens = body.allergens.trim().slice(0, 200);
  }
  if (body.prep_minutes !== undefined) {
    patch.prep_minutes =
      body.prep_minutes === null
        ? null
        : Math.max(1, Math.min(180, Math.trunc(Number(body.prep_minutes))));
  }
  if (typeof body.is_available === "boolean") patch.is_available = body.is_available;
  if (typeof body.sort_order === "number") patch.sort_order = Math.trunc(body.sort_order);

  const { data: item, error } = await staff.supabase
    .from("menu_items")
    .update(patch)
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId)
    .select("*")
    .maybeSingle();

  if (error || !item) {
    return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
  }

  let updatedOptions: unknown[] | undefined;
  if (Array.isArray(body.options)) {
    await staff.supabase
      .from("item_options")
      .delete()
      .eq("item_id", id)
      .eq("restaurant_id", staff.restaurantId);

    const cleanOpts = body.options
      .filter((o) => o.name && o.name.trim())
      .map((o) => ({
        restaurant_id: staff.restaurantId,
        item_id: id,
        name: o.name.trim().slice(0, 80),
        price_paise: Math.max(0, Math.trunc(Number(o.price_paise ?? 0))),
      }));

    if (cleanOpts.length > 0) {
      const { data: opts } = await staff.supabase
        .from("item_options")
        .insert(cleanOpts)
        .select("*");
      updatedOptions = opts ?? [];
    } else {
      updatedOptions = [];
    }
  } else {
    const { data: opts } = await staff.supabase
      .from("item_options")
      .select("*")
      .eq("item_id", id);
    updatedOptions = opts ?? [];
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    itemId: item.id,
    is_available: item.is_available,
  });

  return NextResponse.json({ item: { ...item, item_options: updatedOptions } });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id } = await context.params;
  const { error } = await staff.supabase
    .from("menu_items")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId);

  if (error) {
    return NextResponse.json({ error: "Could not delete item." }, { status: 400 });
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    itemId: id,
  });

  return NextResponse.json({ ok: true });
}

