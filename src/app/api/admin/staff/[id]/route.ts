import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id } = await context.params;
  const { data: target } = await staff.supabase
    .from("staff")
    .select("user_id")
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
  }
  if (target.user_id === staff.userId) {
    return NextResponse.json(
      { error: "You cannot remove your own owner access." },
      { status: 400 }
    );
  }

  const { error } = await staff.supabase
    .from("staff")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", staff.restaurantId);

  if (error) {
    return NextResponse.json({ error: "Could not remove staff member." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

