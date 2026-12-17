import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastRealtime } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const body = (await req.json()) as {
    name?: string;
    sort_order?: number;
    default_prep_minutes?: number | null;
  };

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Category name is required." }, { status: 400 });
  }

  const { data, error } = await staff.supabase
    .from("menu_categories")
    .insert({
      restaurant_id: staff.restaurantId,
      name: name.slice(0, 80),
      sort_order: Math.trunc(Number(body.sort_order ?? 0)),
      is_visible: true,
      default_prep_minutes:
        body.default_prep_minutes != null
          ? Math.max(1, Math.min(180, Math.trunc(Number(body.default_prep_minutes))))
          : null,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create category." }, { status: 400 });
  }

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "menu_updated", {
    categoryId: data.id,
  });

  return NextResponse.json({ category: data }, { status: 201 });
}

