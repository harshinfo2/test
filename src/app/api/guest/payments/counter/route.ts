import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, broadcastTableEvent } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { tableToken?: string };
    const tableToken = (body.tableToken ?? "").trim();
    if (!tableToken || tableToken.length < 32) {
      return NextResponse.json({ error: "Invalid token." }, { status: 400 });
    }

    const admin = getAdminSupabase();
    const { data: table } = await admin
      .from("tables")
      .select("id, restaurant_id, is_active")
      .eq("qr_token", tableToken)
      .maybeSingle();

    if (!table || !table.is_active) {
      return NextResponse.json({ error: "Table unavailable." }, { status: 403 });
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id")
      .eq("table_id", table.id)
      .is("closed_at", null)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ error: "No active bill session." }, { status: 400 });
    }

    const { data: orders } = await admin
      .from("orders")
      .select("total_paise, status")
      .eq("table_session_id", session.id)
      .neq("status", "cancelled");

    const sessionTotalPaise = (orders ?? []).reduce(
      (sum, o) => sum + (o.total_paise ?? 0),
      0
    );

    if (sessionTotalPaise <= 0) {
      return NextResponse.json({ error: "No payable orders found." }, { status: 400 });
    }

    const { data: existingPending } = await admin
      .from("payments")
      .select("*")
      .eq("table_session_id", session.id)
      .eq("method", "counter")
      .eq("status", "pending")
      .maybeSingle();

    let payment = existingPending;
    if (!payment) {
      const { data: created, error } = await admin
        .from("payments")
        .insert({
          restaurant_id: table.restaurant_id,
          table_session_id: session.id,
          method: "counter",
          amount_paise: sessionTotalPaise,
          status: "pending",
          provider_reference: "PAY_AT_COUNTER",
        })
        .select("*")
        .single();

      if (error || !created) {
        return NextResponse.json({ error: "Could not record payment request." }, { status: 500 });
      }
      payment = created;
    }

    // Ensure an open bill call exists for staff
    const { data: existingBillCall } = await admin
      .from("staff_calls")
      .select("id")
      .eq("table_id", table.id)
      .eq("type", "bill")
      .eq("status", "open")
      .maybeSingle();

    if (!existingBillCall) {
      await admin.from("staff_calls").insert({
        restaurant_id: table.restaurant_id,
        table_id: table.id,
        table_session_id: session.id,
        type: "bill",
        status: "open",
      });
    }

    await broadcastTableEvent(table.id, table.restaurant_id, "payment_updated", {
      paymentId: payment.id,
    });

    return NextResponse.json({ payment });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

