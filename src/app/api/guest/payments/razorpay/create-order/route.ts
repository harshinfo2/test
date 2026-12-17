import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    return NextResponse.json(
      {
        configured: false,
        error: "Razorpay keys are not configured on the server yet.",
      },
      { status: 501 }
    );
  }

  try {
    const body = (await req.json()) as { tableToken?: string };
    const tableToken = (body.tableToken ?? "").trim();
    if (!tableToken || tableToken.length < 32) {
      return NextResponse.json({ error: "Invalid table token." }, { status: 400 });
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

    const [{ data: restaurant }, { data: session }] = await Promise.all([
      admin.from("restaurants").select("id, currency, name").eq("id", table.restaurant_id).single(),
      admin
        .from("table_sessions")
        .select("id")
        .eq("table_id", table.id)
        .is("closed_at", null)
        .maybeSingle(),
    ]);

    if (!restaurant || !session) {
      return NextResponse.json({ error: "No open session to pay." }, { status: 400 });
    }

    const [{ data: orders }, { data: paidPayments }] = await Promise.all([
      admin
        .from("orders")
        .select("total_paise, status")
        .eq("table_session_id", session.id)
        .neq("status", "cancelled"),
      admin
        .from("payments")
        .select("amount_paise")
        .eq("table_session_id", session.id)
        .eq("status", "paid"),
    ]);

    const billTotalPaise = (orders ?? []).reduce((s, o) => s + (o.total_paise ?? 0), 0);
    const alreadyPaidPaise = (paidPayments ?? []).reduce((s, p) => s + (p.amount_paise ?? 0), 0);
    const amountDuePaise = billTotalPaise - alreadyPaidPaise;

    if (amountDuePaise <= 0) {
      return NextResponse.json({ error: "Bill is already settled." }, { status: 400 });
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountDuePaise,
        currency: restaurant.currency || "INR",
        receipt: `sess_${session.id.slice(0, 24)}`,
        notes: {
          restaurant_id: restaurant.id,
          table_session_id: session.id,
          table_id: table.id,
        },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      console.error("Razorpay order creation failed:", errText);
      return NextResponse.json(
        { error: "Failed to initialize Razorpay order." },
        { status: 502 }
      );
    }

    const rzpOrder = (await rzpRes.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    await admin.from("payments").insert({
      restaurant_id: restaurant.id,
      table_session_id: session.id,
      method: "razorpay",
      amount_paise: amountDuePaise,
      status: "pending",
      provider_reference: rzpOrder.id,
    });

    return NextResponse.json({
      configured: true,
      orderId: rzpOrder.id,
      amountPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || keyId,
      restaurantName: restaurant.name,
    });
  } catch (err) {
    console.error("Razorpay create-order error:", err);
    return NextResponse.json({ error: "Payment initialization failed." }, { status: 500 });
  }
}

