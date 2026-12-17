import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, broadcastTableEvent } from "@/lib/supabase/admin";
import { getRestaurantSubscriptionAccess } from "@/lib/subscription";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      tableToken?: string;
      category?: string;
      message?: string;
    };

    const tableToken = (body.tableToken ?? "").trim();
    const category = (body.category ?? "General").trim().slice(0, 80);
    const message = (body.message ?? "").trim().slice(0, 500);

    if (!tableToken || tableToken.length < 32) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    if (!category && !message) {
      return NextResponse.json(
        { error: "Please choose a topic or enter a message." },
        { status: 400 }
      );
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

    const { data: helpReq, error } = await admin
      .from("help_requests")
      .insert({
        restaurant_id: table.restaurant_id,
        table_id: table.id,
        table_session_id: session?.id ?? null,
        category,
        message,
        status: "open",
      })
      .select("*")
      .single();

    if (error || !helpReq) {
      return NextResponse.json(
        { error: "Could not submit help request." },
        { status: 500 }
      );
    }

    await broadcastTableEvent(table.id, table.restaurant_id, "help_request_updated", {
      helpRequestId: helpReq.id,
    });

    return NextResponse.json({ helpRequest: helpReq }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

