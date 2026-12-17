import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ callId: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager", "kitchen"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { callId } = await context.params;
  const { data: updated, error } = await staff.supabase
    .from("staff_calls")
    .update({ status: "done" })
    .eq("id", callId)
    .eq("restaurant_id", staff.restaurantId)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json({ error: "Staff call not found." }, { status: 404 });
  }

  await broadcastTableEvent(updated.table_id, staff.restaurantId, "staff_call_updated", {
    callId: updated.id,
    status: "done",
  });

  return NextResponse.json({ call: updated });
}

