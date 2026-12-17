import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, broadcastTableEvent } from "@/lib/supabase/admin";
import { getRestaurantSubscriptionAccess } from "@/lib/subscription";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      tableToken?: string;
      type?: string;
    };

    const tableToken = (body.tableToken ?? "").trim();
    const type = body.type === "bill" ? "bill" : body.type === "waiter" ? "waiter" : null;

    if (!tableToken || tableToken.length < 32 || !type) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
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

    const sub = await getRestaurantSubscriptionAccess(table.restaurant_id);
    if (sub.isBlocked) {
      return NextResponse.json(
        { error: "Ordering is unavailable right now." },
        { status: 403 }
      );
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id")
      .eq("table_id", table.id)
      .is("closed_at", null)
      .maybeSingle();

    // Avoid spamming duplicate open calls of same type within 60 seconds
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const { data: recentCall } = await admin
      .from("staff_calls")
      .select("*")
      .eq("table_id", table.id)
      .eq("type", type)
      .eq("status", "open")
      .gte("created_at", oneMinuteAgo)
      .maybeSingle();

    if (recentCall) {
      return NextResponse.json({ call: recentCall, deduplicated: true });
    }

    const { data: call, error } = await admin
      .from("staff_calls")
      .insert({
        restaurant_id: table.restaurant_id,
        table_id: table.id,
        table_session_id: session?.id ?? null,
        type,
        status: "open",
      })
      .select("*")
      .single();

    if (error || !call) {
      return NextResponse.json({ error: "Could not create staff call." }, { status: 500 });
    }

    await broadcastTableEvent(table.id, table.restaurant_id, "staff_call_updated", {
      callId: call.id,
    });

    return NextResponse.json({ call }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

