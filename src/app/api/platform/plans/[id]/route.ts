import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { getAdminSupabase } from "@/lib/supabase/admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    monthly_price_paise?: number;
    max_tables?: number;
    max_staff?: number;
    features?: string[];
    is_active?: boolean;
  };

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim();
  }
  if (typeof body.monthly_price_paise === "number" && body.monthly_price_paise >= 0) {
    patch.monthly_price_paise = Math.trunc(body.monthly_price_paise);
  }
  if (typeof body.max_tables === "number" && body.max_tables >= 1) {
    patch.max_tables = Math.trunc(body.max_tables);
  }
  if (typeof body.max_staff === "number" && body.max_staff >= 1) {
    patch.max_staff = Math.trunc(body.max_staff);
  }
  if (Array.isArray(body.features)) {
    patch.features = body.features.map((f) => String(f).trim()).filter(Boolean);
  }
  if (typeof body.is_active === "boolean") {
    patch.is_active = body.is_active;
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("subscription_plans")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Plan not found." },
      { status: 400 }
    );
  }

  return NextResponse.json({ plan: data });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const admin = getAdminSupabase();
  const { error } = await admin.from("subscription_plans").delete().eq("id", id);

  if (error) {
    return NextResponse.json(
      {
        error:
          "Cannot delete a plan currently assigned to restaurants. Reassign restaurants first.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}

