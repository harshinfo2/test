import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastRealtime } from "@/lib/supabase/admin";
import type { SpiceLevel } from "@/lib/types";

interface OptionInput {
  name: string;
  price_paise: number;
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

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

  const name = (body.name ?? "").trim();
  const categoryId = (body.category_id ?? "").trim();
  const pricePaise = Math.trunc(Number(body.price_paise ?? 0));

  if (!name || !categoryId || !Number.isFinite(pricePaise) || pricePaise < 0) {
    return NextResponse.json(
      { error: "Name, category and non-negative integer price_paise are required." },
      { status: 400 }
    );
  }

  const spice: SpiceLevel =
    body.spice_level && ["none", "mild", "medium", "hot"].includes(body.spice_level)
      ? body.spice_level
      : "mild";

  const { data: item, error } = await staff.supabase
    .from("menu_items")
    .insert({
      restaurant_id: staff.restaurantId,
      category_id: categoryId,
      name: name.slice(0, 120),
      description: String(body.description ?? "").trim().slice(0, 500),
      price_paise: pricePaise,
      photo_url: body.photo_url?.trim() || "/menu-placeholder.svg",
      is_veg: body.is_veg ?? true,
      spice_level: spice,
      allergens: String(body.allergens ?? "").trim().slice(0, 200),
      prep_minutes:
        body.prep_minutes != null
          ? Math.max(1, Math.min(180, Math.trunc(Number(body.prep_minutes))))
          : null,
      is_available: body.is_available ?? true,
      sort_order: Math.trunc(Number(body.sort_order ?? 0)),
    })
    .select("*")
    .single();

  if (error || !item) {
    return NextResponse.json({ error: error?.message || "Failed to create item." }, { status: 400 });
  }

  let insertedOptions: unknown[] = [];
  if (Array.isArray(body.options) && body.options.length > 0) {
    const cleanOpts = body.options
      .filter((o) => o.name && o.name.trim())
      .map((o) => ({
        restaurant_id: staff.restaurantId,
        item_id: item.id,
        name: o.name.trim().slice(0, 80),
        price_paise: Math.max(0, Math.trunc(Number(o.price_paise ?? 0))),
      }));

    if (cleanOpts.length > 0) {
      const { data: opts } = await staff.supabase
        .from("item_options")
        .insert(cleanOpts)
        .select("*");
      insertedOptions = opts ?? [];
    }
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    itemId: item.id,
  });

  return NextResponse.json(
    { item: { ...item, item_options: insertedOptions } },
    { status: 201 }
  );
}

