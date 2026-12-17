import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { getAdminSupabase } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const admin = getAdminSupabase();
  const { data: plans, error } = await admin
    .from("subscription_plans")
    .select("*")
    .order("monthly_price_paise", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Failed to load plans." }, { status: 500 });
  }

  return NextResponse.json({ plans: plans ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  try {
    const body = (await req.json()) as {
      name?: string;
      monthly_price_paise?: number;
      max_tables?: number;
      max_staff?: number;
      features?: string[];
    };

    const name = (body.name ?? "").trim();
    const monthlyPricePaise = Math.max(
      0,
      Math.trunc(Number(body.monthly_price_paise ?? 0))
    );
    const maxTables = Math.max(1, Math.trunc(Number(body.max_tables ?? 10)));
    const maxStaff = Math.max(1, Math.trunc(Number(body.max_staff ?? 5)));
    const features = Array.isArray(body.features)
      ? body.features.map((f) => String(f).trim()).filter(Boolean)
      : [];

    if (!name) {
      return NextResponse.json({ error: "Plan name is required." }, { status: 400 });
    }

    const admin = getAdminSupabase();
    const { data, error } = await admin
      .from("subscription_plans")
      .insert({
        name,
        monthly_price_paise: monthlyPricePaise,
        max_tables: maxTables,
        max_staff: maxStaff,
        features,
        is_active: true,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Could not create plan." },
        { status: 400 }
      );
    }

    return NextResponse.json({ plan: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

