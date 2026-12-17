import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { generateQrToken } from "@/lib/tokens";
import { parseMenuCsv } from "@/lib/csv";
import type { SubscriptionStatus } from "@/lib/types";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  const admin = getAdminSupabase();
  const [
    { data: restaurants },
    { data: subscriptions },
    { data: plans },
    { data: tables },
    { data: items },
    { data: orders },
    { data: staffRows },
  ] = await Promise.all([
    admin.from("restaurants").select("*").order("created_at", { ascending: false }),
    admin.from("subscriptions").select("*, subscription_plans(*)"),
    admin
      .from("subscription_plans")
      .select("*")
      .order("monthly_price_paise", { ascending: true }),
    admin.from("tables").select("id, restaurant_id"),
    admin.from("menu_items").select("id, restaurant_id"),
    admin.from("orders").select("id, restaurant_id"),
    admin.from("staff").select("id, restaurant_id"),
  ]);

  const countBy = (rows: Array<{ restaurant_id: string }> | null) => {
    const map = new Map<string, number>();
    for (const r of rows ?? []) {
      map.set(r.restaurant_id, (map.get(r.restaurant_id) ?? 0) + 1);
    }
    return map;
  };

  const tCounts = countBy(tables);
  const iCounts = countBy(items);
  const oCounts = countBy(orders);
  const sCounts = countBy(staffRows);
  const subByRest = new Map((subscriptions ?? []).map((s) => [s.restaurant_id, s]));

  let activeCount = 0;
  let trialCount = 0;
  let overdueCount = 0;
  let blockedCount = 0;
  let estimatedMrrPaise = 0;

  const enriched = (restaurants ?? []).map((r) => {
    const sub = subByRest.get(r.id) ?? null;
    const effectiveStatus = r.is_suspended
      ? "suspended"
      : sub?.status ?? "none";

    if (effectiveStatus === "active") {
      activeCount++;
      estimatedMrrPaise += sub?.subscription_plans?.monthly_price_paise ?? 0;
    } else if (effectiveStatus === "trial") {
      trialCount++;
    } else if (effectiveStatus === "overdue") {
      overdueCount++;
      estimatedMrrPaise += sub?.subscription_plans?.monthly_price_paise ?? 0;
    } else {
      blockedCount++;
    }

    return {
      ...r,
      table_count: tCounts.get(r.id) ?? 0,
      item_count: iCounts.get(r.id) ?? 0,
      order_count: oCounts.get(r.id) ?? 0,
      staff_count: sCounts.get(r.id) ?? 0,
      subscription: sub,
      effective_status: effectiveStatus,
    };
  });

  return NextResponse.json({
    restaurants: enriched,
    plans: plans ?? [],
    totals: {
      totalRestaurants: enriched.length,
      activeCount,
      trialCount,
      overdueCount,
      blockedCount,
      totalOrders: (orders ?? []).length,
      estimatedMrrPaise,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requirePlatformAdmin();
  if (auth.error) return auth.error;

  try {
    const body = (await req.json()) as {
      name?: string;
      slug?: string;
      currency?: string;
      taxPercent?: number;
      serviceChargePercent?: number;
      tableCount?: number;
      ownerName?: string;
      ownerEmail?: string;
      ownerPassword?: string;
      planId?: string;
      subscriptionStatus?: SubscriptionStatus;
      renewDays?: number;
      menuCsv?: string;
    };

    const name = (body.name ?? "").trim();
    const rawSlug = (body.slug ?? name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = rawSlug || `rest-${Date.now()}`;
    const ownerEmail = (body.ownerEmail ?? "").trim().toLowerCase();
    const ownerPassword = body.ownerPassword ?? "";
    const ownerName = (body.ownerName ?? "").trim() || "Owner";
    const tableCount = Math.max(1, Math.min(100, Math.trunc(Number(body.tableCount ?? 10))));

    if (!name) {
      return NextResponse.json({ error: "Restaurant name is required." }, { status: 400 });
    }
    if (!ownerEmail || !ownerEmail.includes("@")) {
      return NextResponse.json({ error: "Valid owner email is required." }, { status: 400 });
    }
    if (ownerPassword.length < 6) {
      return NextResponse.json(
        { error: "Owner password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const csvRows = body.menuCsv?.trim() ? parseMenuCsv(body.menuCsv) : [];
    const admin = getAdminSupabase();

    // Resolve plan
    let planId = body.planId?.trim() || "";
    if (!planId) {
      const { data: firstPlan } = await admin
        .from("subscription_plans")
        .select("id")
        .eq("is_active", true)
        .order("monthly_price_paise", { ascending: true })
        .limit(1)
        .maybeSingle();
      planId = firstPlan?.id ?? "";
    }

    // 1. Create restaurant
    const currency = (body.currency ?? "INR").toUpperCase().slice(0, 6);
    const taxPercent = Number(body.taxPercent ?? 5);
    const serviceChargePercent = Number(body.serviceChargePercent ?? 0);

    const { data: restaurant, error: restErr } = await admin
      .from("restaurants")
      .insert({
        name,
        slug,
        currency,
        tax_percent: taxPercent,
        service_charge_percent: serviceChargePercent,
      })
      .select("*")
      .single();

    if (restErr || !restaurant) {
      return NextResponse.json(
        { error: restErr?.message || "Failed to create restaurant." },
        { status: 400 }
      );
    }

    // 1b. Settings & Subscription
    await admin.from("settings").insert({
      restaurant_id: restaurant.id,
      currency,
      tax_percent: taxPercent,
      service_charge_percent: serviceChargePercent,
    });

    if (planId) {
      const renewDays = Math.max(1, Math.trunc(Number(body.renewDays ?? 14)));
      const renewAt = new Date(Date.now() + renewDays * 86400 * 1000).toISOString();
      const subStatus: SubscriptionStatus =
        body.subscriptionStatus &&
        ["trial", "active", "overdue", "expired", "suspended"].includes(
          body.subscriptionStatus
        )
          ? body.subscriptionStatus
          : "trial";

      await admin.from("subscriptions").insert({
        restaurant_id: restaurant.id,
        plan_id: planId,
        status: subStatus,
        renew_at: renewAt,
      });
    }

    // 2. Create or link owner user
    let ownerUserId: string | null = null;
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email: ownerEmail,
      password: ownerPassword,
      email_confirm: true,
      user_metadata: { full_name: ownerName },
    });

    if (createdAuth?.user) {
      ownerUserId = createdAuth.user.id;
    } else if (authErr?.message?.toLowerCase().includes("already")) {
      const { data: listData } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const existing = listData?.users?.find((u) => u.email?.toLowerCase() === ownerEmail);
      if (existing) ownerUserId = existing.id;
    }

    if (!ownerUserId) {
      await admin.from("restaurants").delete().eq("id", restaurant.id);
      return NextResponse.json(
        { error: authErr?.message || "Could not create owner login." },
        { status: 400 }
      );
    }

    await admin.from("staff").insert({
      restaurant_id: restaurant.id,
      user_id: ownerUserId,
      role: "owner",
      full_name: ownerName,
      email: ownerEmail,
    });

    // 3. Create default tables + qr_tokens
    const tableRows = Array.from({ length: tableCount }, (_, i) => ({
      restaurant_id: restaurant.id,
      number: i + 1,
      label: `Table ${i + 1}`,
      qr_token: generateQrToken(slug),
      is_active: true,
    }));
    const { data: insertedTables } = await admin
      .from("tables")
      .insert(tableRows)
      .select("id, restaurant_id, qr_token, is_active");

    if (insertedTables && insertedTables.length > 0) {
      await admin.from("qr_tokens").insert(
        insertedTables.map((t) => ({
          restaurant_id: t.restaurant_id,
          table_id: t.id,
          token: t.qr_token,
          is_active: t.is_active,
        }))
      );
    }

    // 4. Import CSV menu categories & items
    let importedItems = 0;
    if (csvRows.length > 0) {
      const categoryNames = Array.from(new Set(csvRows.map((r) => r.category)));
      const { data: insertedCats } = await admin
        .from("menu_categories")
        .insert(
          categoryNames.map((catName, idx) => ({
            restaurant_id: restaurant.id,
            name: catName,
            sort_order: idx + 1,
            is_visible: true,
          }))
        )
        .select("*");

      const catIdMap = new Map((insertedCats ?? []).map((c) => [c.name, c.id]));

      const itemRows = csvRows
        .filter((r) => catIdMap.has(r.category))
        .map((r, idx) => ({
          restaurant_id: restaurant.id,
          category_id: catIdMap.get(r.category)!,
          name: r.name,
          description: r.description,
          price_paise: r.pricePaise,
          photo_url: "/menu-placeholder.svg",
          is_veg: r.isVeg,
          spice_level: r.spiceLevel,
          allergens: r.allergens,
          prep_minutes: r.prepMinutes,
          is_available: true,
          sort_order: idx + 1,
        }));

      if (itemRows.length > 0) {
        await admin.from("menu_items").insert(itemRows);
        importedItems = itemRows.length;
      }
    }

    return NextResponse.json(
      {
        restaurant,
        tablesCreated: tableRows.length,
        itemsImported: importedItems,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to onboard restaurant.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
