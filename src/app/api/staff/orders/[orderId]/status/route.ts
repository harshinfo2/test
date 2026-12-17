import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/types";

const ALLOWED_STATUSES: OrderStatus[] = [
  "received",
  "accepted",
  "preparing",
  "ready",
  "served",
  "cancelled",
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager", "kitchen"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { orderId } = await context.params;
  const body = (await req.json()) as {
    status?: OrderStatus;
    cancelReason?: string;
  };

  const nextStatus = body.status;
  if (!nextStatus || !ALLOWED_STATUSES.includes(nextStatus)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  if (nextStatus === "cancelled") {
    if (staff.role !== "owner" && staff.role !== "manager") {
      return NextResponse.json(
        { error: "Only owners or managers can cancel orders." },
        { status: 403 }
      );
    }
    if (!body.cancelReason || !body.cancelReason.trim()) {
      return NextResponse.json(
        { error: "Please provide a reason for cancelling." },
        { status: 400 }
      );
    }
  }

  const updateData: Record<string, unknown> = { status: nextStatus };
  if (nextStatus === "cancelled") {
    updateData.cancel_reason = body.cancelReason!.trim().slice(0, 300);
    updateData.timer_paused = false;
  }

  const { data: updated, error } = await staff.supabase
    .from("orders")
    .update(updateData)
    .eq("id", orderId)
    .eq("restaurant_id", staff.restaurantId)
    .select("*, order_items(*)")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { error: "Order not found or update failed." },
      { status: 404 }
    );
  }

  await staff.supabase.from("order_events").insert({
    restaurant_id: staff.restaurantId,
    order_id: updated.id,
    status: nextStatus,
    actor: `${staff.role}:${staff.email}`,
    details:
      nextStatus === "cancelled"
        ? `Cancelled: ${body.cancelReason?.trim()}`
        : `Status updated to ${nextStatus}`,
  });

  await broadcastTableEvent(updated.table_id, staff.restaurantId, "order_updated", {
    orderId: updated.id,
    status: nextStatus,
  });

  return NextResponse.json({ order: updated });
}

