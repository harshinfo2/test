import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastRealtime } from "@/lib/supabase/admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    sort_order?: number;
    is_visible?: boolean;
    default_prep_minutes?: number | null;
  };

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim().slice(0, 80);
  }
  if (typeof body.sort_order === "number") {
    patch.sort_order = Math.trunc(body.sort_order);
  }
  if (typeof body.is_visible === "boolean") {
    patch.is_visible = body.is_visible;
  }
  if (body.default_prep_minutes !== undefined) {
    patch.default_prep_minutes =
      body.default_prep_minutes === null
        ? null
        : Math.max(1, Math.min(180, Math.trunc(Number(body.default_prep_minutes))));
  }

  const { data, error } = await staff.supabase
    .from("menu_categories")
    .update(patch)
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    categoryId: data.id,
  });

  return NextResponse.json({ category: data });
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
    .from("menu_categories")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId);

  if (error) {
    return NextResponse.json({ error: "Could not delete category." }, { status: 400 });
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    categoryId: id,
  });

  return NextResponse.json({ ok: true });
}

