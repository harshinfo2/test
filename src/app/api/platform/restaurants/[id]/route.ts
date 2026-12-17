import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { broadcastRealtime, getAdminSupabase } from "@/lib/supabase/admin";
import type { SubscriptionStatus } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    slug?: string;
    is_suspended?: boolean;
    plan_id?: string;
    subscription_status?: SubscriptionStatus;
    renew_at?: string;
  };

  const admin = getAdminSupabase();

  const restPatch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    restPatch.name = body.name.trim();
  }
  if (typeof body.slug === "string" && body.slug.trim()) {
    restPatch.slug = body.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-");
  }
  if (typeof body.is_suspended === "boolean") {
    restPatch.is_suspended = body.is_suspended;
  }

  if (Object.keys(restPatch).length > 0) {
    const { error: restErr } = await admin
      .from("restaurants")
      .update(restPatch)
      .eq("id", id);

    if (restErr) {
      return NextResponse.json({ error: restErr.message }, { status: 400 });
    }
  }

  if (body.plan_id || body.subscription_status || body.renew_at) {
    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("id, plan_id, status, renew_at")
      .eq("restaurant_id", id)
      .maybeSingle();

    const nextPlanId = body.plan_id || existingSub?.plan_id;
    const nextStatus = body.subscription_status || existingSub?.status || "trial";
    const nextRenewAt =
      body.renew_at ||
      existingSub?.renew_at ||
      new Date(Date.now() + 30 * 86400 * 1000).toISOString();

    if (nextPlanId) {
      const { error: subErr } = await admin.from("subscriptions").upsert(
        {
          restaurant_id: id,
          plan_id: nextPlanId,
          status: nextStatus,
          renew_at: nextRenewAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "restaurant_id" }
      );

      if (subErr) {
        return NextResponse.json({ error: subErr.message }, { status: 400 });
      }
    }
  }

  await broadcastRealtime(`guest-restaurant:${id}`, "subscription_updated", {
    restaurantId: id,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const admin = getAdminSupabase();

  const { error } = await admin.from("restaurants").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete restaurant." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}

