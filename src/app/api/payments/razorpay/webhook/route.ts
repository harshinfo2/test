import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getAdminSupabase, broadcastTableEvent } from "@/lib/supabase/admin";

/**
 * Razorpay Webhook (Phase 2)
 * Confirmed strictly by HMAC-SHA256 webhook signature, never by the browser alone.
 */
export async function POST(req: NextRequest) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook secret not configured." }, { status: 501 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            method?: string;
            status?: string;
            notes?: Record<string, string>;
          };
        };
      };
    };

    const paymentEntity = event.payload?.payment?.entity;
    const razorpayOrderId = paymentEntity?.order_id;

    if (!razorpayOrderId) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const admin = getAdminSupabase();

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const mappedMethod =
        paymentEntity?.method === "upi"
          ? "razorpay_upi"
          : paymentEntity?.method === "card"
            ? "razorpay_card"
            : "razorpay";

      const { data: updated } = await admin
        .from("payments")
        .update({
          status: "paid",
          method: mappedMethod,
          provider_reference: paymentEntity?.id
            ? `${razorpayOrderId}:${paymentEntity.id}`
            : razorpayOrderId,
        })
        .eq("provider_reference", razorpayOrderId)
        .select("id, restaurant_id, table_session_id")
        .maybeSingle();

      if (updated?.table_session_id) {
        const { data: session } = await admin
          .from("table_sessions")
          .select("table_id")
          .eq("id", updated.table_session_id)
          .maybeSingle();
        if (session?.table_id) {
          await broadcastTableEvent(
            session.table_id,
            updated.restaurant_id,
            "payment_updated",
            { paymentId: updated.id, status: "paid" }
          );
        }
      }
    } else if (event.event === "payment.failed") {
      await admin
        .from("payments")
        .update({ status: "failed" })
        .eq("provider_reference", razorpayOrderId);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Razorpay webhook parse error:", err);
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
}

