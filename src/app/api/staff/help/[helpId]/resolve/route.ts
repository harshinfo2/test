import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ helpId: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager", "kitchen"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { helpId } = await context.params;
  const { data: updated, error } = await staff.supabase
    .from("help_requests")
    .update({ status: "resolved" })
    .eq("id", helpId)
    .eq("restaurant_id", staff.restaurantId)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json({ error: "Help request not found." }, { status: 404 });
  }

  await broadcastTableEvent(
    updated.table_id,
    staff.restaurantId,
    "help_request_updated",
    { helpRequestId: updated.id, status: "resolved" }
  );

  return NextResponse.json({ helpRequest: updated });
}

