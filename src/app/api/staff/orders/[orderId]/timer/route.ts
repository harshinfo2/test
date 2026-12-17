import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { broadcastTableEvent } from "@/lib/supabase/admin";

type TimerAction = "add_minutes" | "remove_minutes" | "pause" | "resume" | "reset";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const auth = await requireStaffRole(["owner", "manager"]);
  if (auth.error) return auth.error;
  const { staff } = auth;

  const { orderId } = await context.params;
  const body = (await req.json()) as {
    action?: TimerAction;
    minutes?: number;
  };

  const action = body.action;
  const minutes = Math.max(1, Math.min(120, Math.trunc(Number(body.minutes ?? 5))));

  if (
    !action ||
    !["add_minutes", "remove_minutes", "pause", "resume", "reset"].includes(action)
  ) {
    return NextResponse.json({ error: "Invalid timer action." }, { status: 400 });
  }

  const { data: order, error: fetchErr } = await staff.supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("restaurant_id", staff.restaurantId)
    .maybeSingle();

  if (fetchErr || !order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const nowMs = Date.now();
  const currentPromisedMs = new Date(order.promised_at).getTime();
  let patch: Record<string, unknown> = {};
  let detail = "";

  if (action === "pause") {
    const remaining = order.timer_paused
      ? (order.timer_remaining_seconds ?? 0)
      : Math.max(0, Math.ceil((currentPromisedMs - nowMs) / 1000));
    patch = {
      timer_paused: true,
      timer_remaining_seconds: remaining,
    };
    detail = `Timer paused at ${remaining}s`;
  } else if (action === "resume") {
    const remaining = Math.max(0, order.timer_remaining_seconds ?? 0);
    patch = {
      timer_paused: false,
      timer_remaining_seconds: null,
      promised_at: new Date(nowMs + remaining * 1000).toISOString(),
    };
    detail = `Timer resumed with ${remaining}s left`;
  } else if (action === "add_minutes") {
    if (order.timer_paused) {
      const nextRemaining = Math.max(0, (order.timer_remaining_seconds ?? 0) + minutes * 60);
      patch = { timer_remaining_seconds: nextRemaining };
    } else {
      const baseMs = Math.max(nowMs, currentPromisedMs);
      patch = { promised_at: new Date(baseMs + minutes * 60 * 1000).toISOString() };
    }
    detail = `Added ${minutes} minute(s)`;
  } else if (action === "remove_minutes") {
    if (order.timer_paused) {
      const nextRemaining = Math.max(0, (order.timer_remaining_seconds ?? 0) - minutes * 60);
      patch = { timer_remaining_seconds: nextRemaining };
    } else {
      const nextPromisedMs = Math.max(nowMs, currentPromisedMs - minutes * 60 * 1000);
      patch = { promised_at: new Date(nextPromisedMs).toISOString() };
    }
    detail = `Removed ${minutes} minute(s)`;
  } else if (action === "reset") {
    const defaultMins = staff.restaurant.default_prep_minutes || 15;
    patch = {
      timer_paused: false,
      timer_remaining_seconds: null,
      promised_at: new Date(nowMs + defaultMins * 60 * 1000).toISOString(),
    };
    detail = `Timer reset to ${defaultMins} minute(s)`;
  }

  const { data: updated, error: updErr } = await staff.supabase
    .from("orders")
    .update(patch)
    .eq("id", orderId)
    .eq("restaurant_id", staff.restaurantId)
    .select("*, order_items(*)")
    .single();

  if (updErr || !updated) {
    return NextResponse.json({ error: "Failed to update timer." }, { status: 500 });
  }

  await staff.supabase.from("order_events").insert({
    restaurant_id: staff.restaurantId,
    order_id: updated.id,
    status: updated.status,
    actor: `${staff.role}:${staff.email}`,
    details: detail,
  });

  await broadcastTableEvent(updated.table_id, staff.restaurantId, "order_updated", {
    orderId: updated.id,
    timerAction: action,
  });

  return NextResponse.json({ order: updated });
}

