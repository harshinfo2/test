import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { generateQrToken } from "@/lib/tokens";
import { broadcastRealtime } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff, subscription } = auth;

  const { count: currentTableCount } = await staff.supabase
    .from("tables")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", staff.restaurantId);

  if ((currentTableCount ?? 0) >= subscription.maxTables) {
    return NextResponse.json(
      {
        error: `Your ${subscription.planName} plan allows up to ${subscription.maxTables} tables. Upgrade your plan to add more.`,
      },
      { status: 403 }
    );
  }

  const body = (await req.json()) as { number?: number; label?: string };
  const number = Math.trunc(Number(body.number));
  if (!Number.isFinite(number) || number < 1 || number > 9999) {
    return NextResponse.json({ error: "Invalid table number." }, { status: 400 });
  }

  const label = (body.label ?? "").trim() || `Table ${number}`;
  const qrToken = generateQrToken(staff.restaurant.slug);

  const { data, error } = await staff.supabase
    .from("tables")
    .insert({
      restaurant_id: staff.restaurantId,
      number,
      label,
      qr_token: qrToken,
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Could not create table." },
      { status: 400 }
    );
  }

  await staff.supabase.from("qr_tokens").insert({
    restaurant_id: staff.restaurantId,
    table_id: data.id,
    token: qrToken,
    is_active: true,
  });

  await broadcastRealtime(`guest-restaurant:${staff.restaurantId}`, "table_updated", {
    tableId: data.id,
  });

  return NextResponse.json({ table: data }, { status: 201 });
}
