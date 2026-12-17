import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { id: tableId } = await context.params;

  const { data: session } = await staff.supabase
    .from("table_sessions")
    .select("id")
    .eq("table_id", tableId)
    .eq("restaurant_id", staff.restaurantId)
    .is("closed_at", null)
    .maybeSingle();

  if (!session) {
    return NextResponse.json({ ok: true, message: "No open session." });
  }

  // Mark pending counter payments as paid
  await staff.supabase
    .from("payments")
    .update({ status: "paid" })
    .eq("table_session_id", session.id)
    .eq("restaurant_id", staff.restaurantId)
    .eq("method", "counter")
    .eq("status", "pending");

  // Mark open bill/waiter calls done
  await staff.supabase
    .from("staff_calls")
    .update({ status: "done" })
    .eq("table_id", tableId)
    .eq("restaurant_id", staff.restaurantId)
    .eq("status", "open");

  await staff.supabase
    .from("table_sessions")
    .update({ closed_at: new Date().toISOString() })
    .eq("id", session.id)
    .eq("restaurant_id", staff.restaurantId);

  await broadcastTableEvent(tableId, staff.restaurantId, "session_closed", {
    sessionId: session.id,
  });

  return NextResponse.json({ ok: true });
}

