import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";
import { generateQrToken } from "@/lib/tokens";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id } = await context.params;
  const body = (await req.json()) as {
    label?: string;
    is_active?: boolean;
    regenerate_token?: boolean;
  };

  const patch: Record<string, unknown> = {};
  if (typeof body.label === "string" && body.label.trim()) {
    patch.label = body.label.trim().slice(0, 60);
  }
  if (typeof body.is_active === "boolean") {
    patch.is_active = body.is_active;
  }
  const newToken = body.regenerate_token
    ? generateQrToken(staff.restaurant.slug)
    : null;
  if (newToken) {
    patch.qr_token = newToken;
  }

  const { data, error } = await staff.supabase
    .from("tables")
    .update(patch)
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "Table not found or update failed." }, { status: 404 });
  }

  if (newToken) {
    await staff.supabase
      .from("qr_tokens")
      .update({ is_active: false })
      .eq("table_id", id)
      .eq("restaurant_id", staff.restaurantId);

    await staff.supabase.from("qr_tokens").insert({
      restaurant_id: staff.restaurantId,
      table_id: id,
      token: newToken,
      is_active: data.is_active,
    });
  } else if (typeof body.is_active === "boolean") {
    await staff.supabase
      .from("qr_tokens")
      .update({ is_active: body.is_active })
      .eq("table_id", id)
      .eq("token", data.qr_token)
      .eq("restaurant_id", staff.restaurantId);
  }

  await broadcastTableEvent(data.id, staff.restaurantId, "table_updated", {
    tableId: data.id,
    is_active: data.is_active,
  });

  return NextResponse.json({ table: data });
}
