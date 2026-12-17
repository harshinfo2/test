import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, broadcastTableEvent } from "@/lib/supabase/admin";
import { calculateTotalsPaise } from "@/lib/money";
import { checkTableOrderRateLimit } from "@/lib/rate-limit";
import { getRestaurantSubscriptionAccess } from "@/lib/subscription";

interface CartLineInput {
  menuItemId: string;
  quantity: number;
  notes?: string;
  optionIds?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      tableToken?: string;
      clientRequestId?: string;
      notes?: string;
      items?: CartLineInput[];
    };

    const tableToken = (body.tableToken ?? "").trim();
    const clientRequestId = (body.clientRequestId ?? "").trim() || null;
    const orderNotes = String(body.notes ?? "").trim().slice(0, 500);
    const requestedItems = Array.isArray(body.items) ? body.items : [];

    if (!tableToken || tableToken.length < 32) {
      return NextResponse.json({ error: "Invalid table token." }, { status: 400 });
    }
    if (requestedItems.length === 0 || requestedItems.length > 50) {
      return NextResponse.json(
        { error: "Order must contain between 1 and 50 items." },
        { status: 400 }
      );
    }

    const admin = getAdminSupabase();

    // 1. Resolve table & restaurant
    const { data: table } = await admin
      .from("tables")
      .select("id, restaurant_id, number, label, is_active")
      .eq("qr_token", tableToken)
      .maybeSingle();

    if (!table || !table.is_active) {
      return NextResponse.json(
        { error: "Table is invalid or currently disabled." },
        { status: 403 }
      );
    }

    const sub = await getRestaurantSubscriptionAccess(table.restaurant_id);
    if (sub.isBlocked) {
      return NextResponse.json(
        { error: "Ordering is unavailable right now." },
        { status: 403 }
      );
    }

    const { data: restaurant } = await admin
      .from("restaurants")
      .select(
        "id, tax_percent, service_charge_percent, ordering_enabled, default_prep_minutes"
      )
      .eq("id", table.restaurant_id)
      .single();

    if (!restaurant || !restaurant.ordering_enabled) {
      return NextResponse.json(
        { error: "Ordering is currently paused for this restaurant." },
        { status: 403 }
      );
    }

    // 2. Find or create open session
    let { data: session } = await admin
      .from("table_sessions")
      .select("id")
      .eq("table_id", table.id)
      .is("closed_at", null)
      .maybeSingle();

    if (!session) {
      const { data: createdSession, error: sessErr } = await admin
        .from("table_sessions")
        .insert({
          restaurant_id: restaurant.id,
          table_id: table.id,
        })
        .select("id")
        .single();

      if (sessErr) {
        // Handle concurrent creation on partial unique index
        const { data: existing } = await admin
          .from("table_sessions")
          .select("id")
          .eq("table_id", table.id)
          .is("closed_at", null)
          .maybeSingle();
        session = existing;
      } else {
        session = createdSession;
      }
    }

    if (!session) {
      return NextResponse.json(
        { error: "Could not open table session." },
        { status: 500 }
      );
    }

    // 3. Idempotency check (prevent double submit)
    if (clientRequestId) {
      const { data: existingOrder } = await admin
        .from("orders")
        .select("*, order_items(*)")
        .eq("table_session_id", session.id)
        .eq("client_request_id", clientRequestId)
        .maybeSingle();

      if (existingOrder) {
        return NextResponse.json({ order: existingOrder, duplicate: true }, { status: 200 });
      }
    }

    // 4. Rate limit (10 orders in 10 minutes per table)
    const rateCheck = await checkTableOrderRateLimit(table.id, 10, 10);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many orders placed from this table. Please wait a few minutes." },
        { status: 429 }
      );
    }

    // 5. Fetch authoritative menu items, categories, and options from DB
    const itemIds = Array.from(
      new Set(requestedItems.map((i) => i.menuItemId).filter(Boolean))
    );

    const [{ data: dbItems }, { data: dbCategories }, { data: dbOptions }] =
      await Promise.all([
        admin
          .from("menu_items")
          .select(
            "id, restaurant_id, category_id, name, price_paise, prep_minutes, is_available"
          )
          .eq("restaurant_id", restaurant.id)
          .in("id", itemIds),
        admin
          .from("menu_categories")
          .select("id, is_visible, default_prep_minutes")
          .eq("restaurant_id", restaurant.id),
        admin
          .from("item_options")
          .select("id, item_id, name, price_paise")
          .eq("restaurant_id", restaurant.id)
          .in("item_id", itemIds),
      ]);

    const itemMap = new Map((dbItems ?? []).map((it) => [it.id, it]));
    const catMap = new Map((dbCategories ?? []).map((c) => [c.id, c]));
    const optionMap = new Map((dbOptions ?? []).map((o) => [o.id, o]));

    let subtotalPaise = 0;
    let maxPrepMinutes = 0;
    const orderItemsToInsert: Array<{
      restaurant_id: string;
      menu_item_id: string;
      name_snapshot: string;
      price_snapshot_paise: number;
      quantity: number;
      notes: string;
      options_snapshot: Array<{ id: string; name: string; price_paise: number }>;
    }> = [];

    for (const line of requestedItems) {
      const qty = Math.trunc(Number(line.quantity));
      if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
        return NextResponse.json({ error: "Invalid item quantity." }, { status: 400 });
      }
      const dbItem = itemMap.get(line.menuItemId);
      if (!dbItem || !dbItem.is_available) {
        return NextResponse.json(
          { error: "One or more selected items are no longer available." },
          { status: 409 }
        );
      }
      const cat = catMap.get(dbItem.category_id);
      if (!cat || !cat.is_visible) {
        return NextResponse.json(
          { error: "One or more selected items belong to a hidden category." },
          { status: 409 }
        );
      }

      const selectedOptIds = Array.from(new Set(line.optionIds ?? []));
      const selectedOpts: Array<{ id: string; name: string; price_paise: number }> = [];
      let optionsTotalPaise = 0;

      for (const optId of selectedOptIds) {
        const opt = optionMap.get(optId);
        if (!opt || opt.item_id !== dbItem.id) {
          return NextResponse.json({ error: "Invalid item option." }, { status: 400 });
        }
        optionsTotalPaise += opt.price_paise;
        selectedOpts.push({
          id: opt.id,
          name: opt.name,
          price_paise: opt.price_paise,
        });
      }

      const unitPricePaise = dbItem.price_paise + optionsTotalPaise;
      subtotalPaise += unitPricePaise * qty;

      const itemPrep =
        dbItem.prep_minutes ??
        cat.default_prep_minutes ??
        restaurant.default_prep_minutes ??
        15;
      if (itemPrep > maxPrepMinutes) {
        maxPrepMinutes = itemPrep;
      }

      orderItemsToInsert.push({
        restaurant_id: restaurant.id,
        menu_item_id: dbItem.id,
        name_snapshot: dbItem.name,
        price_snapshot_paise: unitPricePaise,
        quantity: qty,
        notes: String(line.notes ?? "").trim().slice(0, 300),
        options_snapshot: selectedOpts,
      });
    }

    const totals = calculateTotalsPaise({
      subtotalPaise,
      taxPercent: Number(restaurant.tax_percent),
      serviceChargePercent: Number(restaurant.service_charge_percent),
    });

    const prepMinutes = Math.max(1, maxPrepMinutes || restaurant.default_prep_minutes || 15);
    const now = Date.now();
    const promisedAt = new Date(now + prepMinutes * 60 * 1000).toISOString();

    // Generate readable order number for today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { count: todayCount } = await admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurant.id)
      .gte("created_at", startOfDay.toISOString());

    const seq = 101 + (todayCount ?? 0);
    const randSuffix = Math.floor(10 + Math.random() * 89);
    const orderNumber = `ORD-${seq}-${randSuffix}`;

    const { data: createdOrder, error: orderErr } = await admin
      .from("orders")
      .insert({
        restaurant_id: restaurant.id,
        table_session_id: session.id,
        table_id: table.id,
        order_number: orderNumber,
        status: "received",
        notes: orderNotes,
        subtotal_paise: totals.subtotalPaise,
        tax_paise: totals.taxPaise,
        service_charge_paise: totals.serviceChargePaise,
        total_paise: totals.totalPaise,
        promised_at: promisedAt,
        timer_paused: false,
        timer_remaining_seconds: null,
        client_request_id: clientRequestId,
      })
      .select("*")
      .single();

    if (orderErr || !createdOrder) {
      console.error("Insert order error:", orderErr);
      return NextResponse.json(
        { error: "Failed to place order. Please try again." },
        { status: 500 }
      );
    }

    const { data: insertedItems, error: itemsErr } = await admin
      .from("order_items")
      .insert(
        orderItemsToInsert.map((row) => ({
          ...row,
          order_id: createdOrder.id,
        }))
      )
      .select("*");

    if (itemsErr) {
      console.error("Insert order_items error:", itemsErr);
    }

    await admin.from("order_events").insert({
      restaurant_id: restaurant.id,
      order_id: createdOrder.id,
      status: "received",
      actor: `guest:${table.label}`,
      details: `Order placed with ${orderItemsToInsert.length} line item(s)`,
    });

    await broadcastTableEvent(table.id, restaurant.id, "order_updated", {
      orderId: createdOrder.id,
      status: "received",
    });

    return NextResponse.json(
      {
        order: {
          ...createdOrder,
          order_items: insertedItems ?? [],
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/guest/orders error:", err);
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

