"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  Globe,
  HelpCircle,
  Loader2,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { calculateTotalsPaise, formatPaise } from "@/lib/money";
import { computeRemainingSeconds, formatCountdown } from "@/lib/timers";
import { getGuestMessages, type GuestLocale } from "@/lib/i18n/messages";
import type {
  GuestBootstrapPayload,
  ItemOption,
  MenuItem,
  OrderStatus,
} from "@/lib/types";

interface CartLine {
  key: string;
  item: MenuItem;
  quantity: number;
  notes: string;
  selectedOptions: ItemOption[];
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function VegMarker({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      aria-label={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex items-center justify-center w-4 h-4 rounded-sm border shrink-0 ${
        isVeg ? "border-emerald-600" : "border-red-600"
      }`}
    >
      <span
        className={`w-2 h-2 rounded-full ${
          isVeg ? "bg-emerald-600" : "bg-red-600"
        }`}
      />
    </span>
  );
}

const ORDER_STEPS: OrderStatus[] = [
  "received",
  "accepted",
  "preparing",
  "ready",
  "served",
];

export function GuestOrderingClient({ tableToken }: { tableToken: string }) {
  const [locale, setLocale] = useState<GuestLocale>("en");
  const t = getGuestMessages(locale);

  const [data, setData] = useState<GuestBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"menu" | "orders" | "bill">("menu");
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [vegOnly, setVegOnly] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderNotes, setOrderNotes] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [detailNotes, setDetailNotes] = useState("");
  const [detailOptionIds, setDetailOptionIds] = useState<string[]>([]);

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const clientRequestIdRef = useRef<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpCategory, setHelpCategory] = useState("");
  const [helpMessage, setHelpMessage] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/guest/bootstrap?token=${encodeURIComponent(tableToken)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const payload = (await res.json()) as GuestBootstrapPayload;
      setData(payload);
    } catch {
      // Keep existing state on transient offline moment
    } finally {
      setLoading(false);
    }
  }, [tableToken]);

  useEffect(() => {
    const id = setTimeout(() => {
      void fetchBootstrap();
    }, 0);
    return () => clearTimeout(id);
  }, [fetchBootstrap]);

  // Live 1s countdown ticker
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Supabase Realtime Broadcast subscriptions (table + restaurant)
  const tableId = data?.table?.id;
  const restaurantId = data?.restaurant?.id;

  useEffect(() => {
    if (!tableId || !restaurantId) return;

    const supabase = createBrowserSupabaseClient();
    const tableChannel = supabase
      .channel(`guest-table:${tableId}`)
      .on("broadcast", { event: "*" }, () => {
        fetchBootstrap();
      })
      .subscribe();

    const restChannel = supabase
      .channel(`guest-restaurant:${restaurantId}`)
      .on("broadcast", { event: "*" }, () => {
        fetchBootstrap();
      })
      .subscribe();

    // Gentle fallback sync while tab is visible
    const fallbackTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchBootstrap();
      }
    }, 8000);

    return () => {
      clearInterval(fallbackTimer);
      supabase.removeChannel(tableChannel);
      supabase.removeChannel(restChannel);
    };
  }, [tableId, restaurantId, fetchBootstrap]);

  const categories = useMemo(() => data?.categories ?? [], [data?.categories]);
  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const orders = useMemo(() => data?.orders ?? [], [data?.orders]);
  const payments = useMemo(() => data?.payments ?? [], [data?.payments]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (activeCategoryId !== "all" && item.category_id !== activeCategoryId) {
        return false;
      }
      if (vegOnly && !item.is_veg) {
        return false;
      }
      return true;
    });
  }, [items, activeCategoryId, vegOnly]);

  const cartSummary = useMemo(() => {
    let subtotalPaise = 0;
    let count = 0;
    for (const line of cart) {
      const optSum = line.selectedOptions.reduce((s, o) => s + o.price_paise, 0);
      subtotalPaise += (line.item.price_paise + optSum) * line.quantity;
      count += line.quantity;
    }
    const totals = calculateTotalsPaise({
      subtotalPaise,
      taxPercent: Number(data?.restaurant?.tax_percent ?? 0),
      serviceChargePercent: Number(data?.restaurant?.service_charge_percent ?? 0),
    });
    return { count, ...totals };
  }, [cart, data?.restaurant?.tax_percent, data?.restaurant?.service_charge_percent]);

  function getItemQuantityInCart(itemId: string): number {
    return cart
      .filter((c) => c.item.id === itemId)
      .reduce((sum, c) => sum + c.quantity, 0);
  }

  function buildLineKey(itemId: string, optionIds: string[], notes: string): string {
    const sortedOpts = [...optionIds].sort().join(",");
    return `${itemId}__${sortedOpts}__${notes.trim().toLowerCase()}`;
  }

  function addSimpleItem(item: MenuItem) {
    const key = buildLineKey(item.id, [], "");
    clientRequestIdRef.current = null;
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: Math.min(99, copy[idx].quantity + 1) };
        return copy;
      }
      return [...prev, { key, item, quantity: 1, notes: "", selectedOptions: [] }];
    });
  }

  function decrementSimpleItem(itemId: string) {
    clientRequestIdRef.current = null;
    setCart((prev) => {
      const idx = prev.findLastIndex((l) => l.item.id === itemId);
      if (idx === -1) return prev;
      const line = prev[idx];
      if (line.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      const copy = [...prev];
      copy[idx] = { ...line, quantity: line.quantity - 1 };
      return copy;
    });
  }

  function openItemSheet(item: MenuItem) {
    setDetailItem(item);
    setDetailNotes("");
    setDetailOptionIds([]);
  }

  function addConfiguredItem() {
    if (!detailItem) return;
    const selectedOptions = (detailItem.item_options ?? []).filter((o) =>
      detailOptionIds.includes(o.id)
    );
    const key = buildLineKey(detailItem.id, detailOptionIds, detailNotes);
    clientRequestIdRef.current = null;
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: Math.min(99, copy[idx].quantity + 1) };
        return copy;
      }
      return [
        ...prev,
        {
          key,
          item: detailItem,
          quantity: 1,
          notes: detailNotes.trim(),
          selectedOptions,
        },
      ];
    });
    setDetailItem(null);
  }

  function updateCartLineQty(key: string, delta: number) {
    clientRequestIdRef.current = null;
    setCart((prev) =>
      prev
        .map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
  }

  async function handlePlaceOrder() {
    if (submittingOrder || cart.length === 0) return;
    setSubmittingOrder(true);
    setErrorBanner(null);

    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    try {
      const res = await fetch("/api/guest/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableToken,
          clientRequestId: clientRequestIdRef.current,
          notes: orderNotes,
          items: cart.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
            notes: line.notes,
            optionIds: line.selectedOptions.map((o) => o.id),
          })),
        }),
      });

      const result = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorBanner(
          res.status === 429 ? t.rateLimitError : result.error || t.genericError
        );
        return;
      }

      clientRequestIdRef.current = null;
      setCart([]);
      setOrderNotes("");
      setCartOpen(false);
      setActiveTab("orders");
      await fetchBootstrap();
    } catch {
      setErrorBanner(t.genericError);
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function handleStaffCall(type: "waiter" | "bill") {
    setBusyAction(type);
    try {
      const res = await fetch("/api/guest/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableToken, type }),
      });
      if (res.ok) {
        showToast(type === "waiter" ? t.waiterCalledToast : t.billRequestedToast);
        await fetchBootstrap();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePayAtCounter() {
    setBusyAction("counter");
    try {
      const res = await fetch("/api/guest/payments/counter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableToken }),
      });
      if (res.ok) {
        showToast(t.counterPaymentRecorded);
        await fetchBootstrap();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRazorpayPay() {
    setBusyAction("razorpay");
    setErrorBanner(null);
    try {
      const res = await fetch("/api/guest/payments/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableToken }),
      });
      const payload = (await res.json()) as {
        configured?: boolean;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        keyId?: string;
        restaurantName?: string;
        error?: string;
      };

      if (res.status === 501 || payload.configured === false) {
        showToast(t.payOnlineNotConfigured);
        return;
      }

      if (!res.ok || !payload.orderId || !payload.keyId) {
        setErrorBanner(payload.error || t.genericError);
        return;
      }

      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Razorpay SDK load failed"));
          document.body.appendChild(script);
        });
      }

      if (!window.Razorpay) {
        setErrorBanner(t.genericError);
        return;
      }

      const rzp = new window.Razorpay({
        key: payload.keyId,
        amount: payload.amountPaise,
        currency: payload.currency,
        name: payload.restaurantName || data?.restaurant?.name,
        description: `${data?.table?.label || "Table"} Bill`,
        order_id: payload.orderId,
        handler: () => {
          // Confirmation comes strictly from webhook -> Realtime broadcast
          showToast("Payment submitted! Confirming with Razorpay...");
          setTimeout(() => fetchBootstrap(), 2000);
        },
      });
      rzp.open();
    } catch {
      setErrorBanner(t.genericError);
    } finally {
      setBusyAction(null);
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 px-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600 mb-3" />
        <p className="text-sm text-stone-600">{t.loadingMenu}</p>
      </div>
    );
  }

  // Invalid or inactive table
  if (!data || data.status === "invalid_token") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-5">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-stone-200 p-6 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900">{t.invalidQrTitle}</h1>
          <p className="text-sm text-stone-600 mt-2">{t.invalidQrBody}</p>
        </div>
      </div>
    );
  }

  if (data.status === "subscription_inactive") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-5">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-stone-200 p-6 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-700 flex items-center justify-center mx-auto mb-4">
            <Store className="h-6 w-6" />
          </div>
          {data.restaurant?.name && (
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
              {data.restaurant.name}
            </p>
          )}
          <h1 className="text-lg font-bold text-stone-900">
            {t.subscriptionUnavailableTitle}
          </h1>
          <p className="text-sm text-stone-600 mt-2">
            {t.subscriptionUnavailableBody}
          </p>
        </div>
      </div>
    );
  }

  if (data.status === "table_inactive" || !data.restaurant || !data.table) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-5">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-stone-200 p-6 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
            <Store className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
            {data.restaurant?.name}
          </p>
          <h1 className="text-lg font-bold text-stone-900">{t.tableOffTitle}</h1>
          <p className="text-sm text-stone-600 mt-2">{t.tableOffBody}</p>
        </div>
      </div>
    );
  }

  const restaurant = data.restaurant;
  const table = data.table;
  const currency = restaurant.currency || "INR";

  const activeOrders = orders.filter((o) => o.status !== "cancelled");
  const billSummary = activeOrders.reduce(
    (acc, o) => ({
      subtotal: acc.subtotal + o.subtotal_paise,
      tax: acc.tax + o.tax_paise,
      serviceCharge: acc.serviceCharge + (o.service_charge_paise ?? 0),
      total: acc.total + o.total_paise,
    }),
    { subtotal: 0, tax: 0, serviceCharge: 0, total: 0 }
  );

  const isPaid = payments.some((p) => p.status === "paid");
  const hasCounterPending = payments.some(
    (p) => p.method === "counter" && p.status === "pending"
  );

  return (
    <div className="min-h-screen pb-28 max-w-lg mx-auto shadow-sm bg-white min-w-0">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {restaurant.logo_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="w-9 h-9 rounded-xl object-cover border border-stone-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Utensils className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-base font-bold text-stone-900 truncate">
                {restaurant.name}
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800">
                {table.label || `Table ${table.number}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setHelpCategory(t.helpQuickChoices[0] ?? "Other");
                setHelpMessage("");
                setHelpOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {t.needHelp}
            </button>
            <button
              type="button"
              onClick={() => setLocale((l) => (l === "en" ? "hi" : "en"))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <Globe className="h-3.5 w-3.5" />
              {t.langToggleLabel}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 mt-3 bg-stone-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("menu")}
            className={`py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === "menu"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-600"
            }`}
          >
            {t.tabMenu}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 ${
              activeTab === "orders"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-600"
            }`}
          >
            {t.tabOrders}
            {orders.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-orange-600 text-white text-[10px]">
                {orders.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("bill")}
            className={`py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === "bill"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-600"
            }`}
          >
            {t.tabBill}
          </button>
        </div>
      </header>

      {/* Toast & Banners */}
      {toast && (
        <div className="mx-3.5 mt-3 rounded-xl bg-emerald-600 text-white px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {errorBanner && (
        <div className="mx-3.5 mt-3 rounded-xl bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!restaurant.ordering_enabled && (
        <div className="mx-3.5 mt-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5 text-xs font-medium">
          {t.orderingPausedBanner}
        </div>
      )}

      {/* MENU TAB */}
      {activeTab === "menu" && (
        <div className="px-3.5 pt-3">
          {/* Category Tabs & Veg Filter */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 ${
                vegOnly
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-stone-700 border-stone-200"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-current" />
              {t.vegOnly}
            </button>
            <button
              type="button"
              onClick={() => setActiveCategoryId("all")}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                activeCategoryId === "all"
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-200"
              }`}
            >
              {t.allItems}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  activeCategoryId === cat.id
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-700 border-stone-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Item Cards */}
          <div className="space-y-3 mt-2">
            {filteredItems.map((item) => {
              const qtyInCart = getItemQuantityInCart(item.id);
              const hasOptions = (item.item_options?.length ?? 0) > 0;
              return (
                <div
                  key={item.id}
                  onClick={() => openItemSheet(item)}
                  className="rounded-2xl border border-stone-200 bg-white p-3 flex gap-3 cursor-pointer hover:border-orange-300 transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <VegMarker isVeg={item.is_veg} />
                      <h3 className="text-sm font-bold text-stone-900 truncate">
                        {item.name}
                      </h3>
                    </div>

                    <p className="text-xs font-bold text-stone-900 mb-1">
                      {formatPaise(item.price_paise, currency)}
                    </p>

                    {item.description && (
                      <p className="text-xs text-stone-600 line-clamp-2 mb-1.5">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {item.spice_level !== "none" && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 font-medium">
                          <Flame className="h-3 w-3" />
                          {t.spice[item.spice_level]}
                        </span>
                      )}
                      {item.prep_minutes && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                          <Clock className="h-3 w-3" />
                          {item.prep_minutes} {t.prepMinsSuffix}
                        </span>
                      )}
                      {item.allergens && (
                        <span className="text-[11px] text-stone-500">
                          {t.allergensPrefix} {item.allergens}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-between shrink-0 w-24">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.photo_url || "/menu-placeholder.svg"}
                      alt={item.name}
                      className="w-24 h-20 rounded-xl object-cover border border-stone-100 bg-orange-50"
                    />

                    <div
                      className="-mt-3 relative z-10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!restaurant.ordering_enabled ? null : qtyInCart === 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            hasOptions ? openItemSheet(item) : addSimpleItem(item)
                          }
                          className="px-4 py-1.5 rounded-lg bg-white border border-orange-500 text-orange-600 text-xs font-bold shadow-sm hover:bg-orange-50"
                        >
                          {t.add} {hasOptions ? "+" : ""}
                        </button>
                      ) : (
                        <div className="inline-flex items-center rounded-lg bg-orange-600 text-white shadow-sm">
                          <button
                            type="button"
                            onClick={() => decrementSimpleItem(item.id)}
                            className="p-1.5 hover:bg-orange-700 rounded-l-lg"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-2 text-xs font-bold">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              hasOptions ? openItemSheet(item) : addSimpleItem(item)
                            }
                            className="p-1.5 hover:bg-orange-700 rounded-r-lg"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ORDERS TAB */}
      {activeTab === "orders" && (
        <div className="px-3.5 pt-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900">
              {t.activeOrdersTitle}
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab("menu")}
              className="text-xs font-semibold text-orange-600 hover:underline"
            >
              + {t.addMoreItems}
            </button>
          </div>

          {/* Quick Table Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("menu")}
              className="rounded-xl border border-stone-200 bg-white px-2 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 text-center"
            >
              {t.addMoreItems}
            </button>
            <button
              type="button"
              disabled={busyAction === "waiter"}
              onClick={() => handleStaffCall("waiter")}
              className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 flex items-center justify-center gap-1"
            >
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.callWaiter}</span>
            </button>
            <button
              type="button"
              disabled={busyAction === "bill"}
              onClick={() => {
                handleStaffCall("bill");
                setActiveTab("bill");
              }}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 flex items-center justify-center gap-1"
            >
              <Receipt className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.requestBill}</span>
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
              {t.noOrdersYet}
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const remainingSec = computeRemainingSeconds(order, nowMs);
                const isDoneOrCancelled =
                  order.status === "served" || order.status === "cancelled";
                const showTimer =
                  restaurant.timer_visible_to_guest && !isDoneOrCancelled;

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-stone-900">
                          {t.orderNumberPrefix} {order.order_number}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {new Date(order.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          order.status === "cancelled"
                            ? "bg-red-100 text-red-700"
                            : order.status === "ready" || order.status === "served"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {t.statusLabels[order.status]}
                      </span>
                    </div>

                    {/* Live Countdown Timer */}
                    {showTimer && (
                      <div className="rounded-xl bg-stone-50 border border-stone-200 px-3 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-orange-600" />
                          {t.estimatedTimeLeft}
                        </span>
                        {order.timer_paused ? (
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                            {t.pausedLabel} ({formatCountdown(remainingSec)})
                          </span>
                        ) : remainingSec === 0 ? (
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 flex items-center gap-1">
                            <Sparkles className="h-3.5 w-3.5" />
                            {t.almostReadyLabel}
                          </span>
                        ) : (
                          <span className="font-mono text-base font-bold text-stone-900">
                            {formatCountdown(remainingSec)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Progress Steps */}
                    {order.status !== "cancelled" && (
                      <div className="grid grid-cols-5 gap-1">
                        {ORDER_STEPS.map((step, idx) => {
                          const currentIdx = ORDER_STEPS.indexOf(order.status);
                          const reached = idx <= currentIdx;
                          return (
                            <div key={step} className="text-center">
                              <div
                                className={`h-1.5 rounded-full mb-1 ${
                                  reached ? "bg-orange-600" : "bg-stone-200"
                                }`}
                              />
                              <span
                                className={`text-[10px] block truncate ${
                                  reached
                                    ? "font-semibold text-stone-800"
                                    : "text-stone-400"
                                }`}
                              >
                                {t.statusLabels[step]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {order.status === "cancelled" && order.cancel_reason && (
                      <p className="text-xs text-red-600 bg-red-50 rounded-lg px-2.5 py-1.5">
                        {t.cancelledReasonPrefix} {order.cancel_reason}
                      </p>
                    )}

                    {/* Items */}
                    <div className="border-t border-stone-100 pt-2.5 space-y-1.5">
                      {(order.order_items ?? []).map((oi) => (
                        <div key={oi.id} className="text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="font-medium text-stone-800">
                              {oi.quantity} × {oi.name_snapshot}
                            </span>
                            <span className="text-stone-700 font-medium shrink-0">
                              {formatPaise(
                                oi.price_snapshot_paise * oi.quantity,
                                currency
                              )}
                            </span>
                          </div>
                          {oi.options_snapshot && oi.options_snapshot.length > 0 && (
                            <p className="text-[11px] text-stone-500 pl-4">
                              + {oi.options_snapshot.map((o) => o.name).join(", ")}
                            </p>
                          )}
                          {oi.notes && (
                            <p className="text-[11px] font-semibold text-amber-800 pl-4">
                              Note: {oi.notes}
                            </p>
                          )}
                        </div>
                      ))}
                      {order.notes && (
                        <p className="text-[11px] font-semibold text-amber-800 pt-1">
                          Order note: {order.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BILL TAB */}
      {activeTab === "bill" && (
        <div className="px-3.5 pt-4 space-y-4">
          <h2 className="text-base font-bold text-stone-900">{t.billTitle}</h2>

          {activeOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
              {t.billEmpty}
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    {t.servedItemsHeading}
                  </span>
                  {isPaid ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                      {t.paymentPaidBadge}
                    </span>
                  ) : hasCounterPending ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                      {t.paymentPendingBadge}
                    </span>
                  ) : null}
                </div>

                <div className="space-y-2 border-b border-stone-100 pb-3">
                  {activeOrders.flatMap((o) =>
                    (o.order_items ?? []).map((oi) => (
                      <div
                        key={oi.id}
                        className="flex justify-between text-xs text-stone-700"
                      >
                        <span>
                          {oi.quantity} × {oi.name_snapshot}
                        </span>
                        <span className="font-medium">
                          {formatPaise(
                            oi.price_snapshot_paise * oi.quantity,
                            currency
                          )}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>{t.subtotal}</span>
                    <span>{formatPaise(billSummary.subtotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {t.tax} ({restaurant.tax_percent}%)
                    </span>
                    <span>{formatPaise(billSummary.tax, currency)}</span>
                  </div>
                  {billSummary.serviceCharge > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>
                        {t.serviceCharge} ({restaurant.service_charge_percent}%)
                      </span>
                      <span>
                        {formatPaise(billSummary.serviceCharge, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-stone-900 pt-2 border-t border-stone-100">
                    <span>{t.total}</span>
                    <span>{formatPaise(billSummary.total, currency)}</span>
                  </div>
                </div>
              </div>

              {!isPaid && (
                <div className="space-y-3">
                  {/* Phase 1: Pay at Counter */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-stone-900">
                      {t.payAtCounterTitle}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1 mb-3">
                      {t.payAtCounterDesc}
                    </p>
                    <button
                      type="button"
                      disabled={busyAction === "counter"}
                      onClick={handlePayAtCounter}
                      className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 disabled:opacity-60"
                    >
                      {t.payAtCounterBtn}
                    </button>
                  </div>

                  {/* Phase 2: Razorpay */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-orange-600" />
                      {t.payOnlineTitle}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1 mb-3">
                      {t.payOnlineDesc}
                    </p>
                    <button
                      type="button"
                      disabled={busyAction === "razorpay"}
                      onClick={handleRazorpayPay}
                      className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-60"
                    >
                      {t.payOnlineBtn}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Sticky Bottom Cart Bar */}
      {cartSummary.count > 0 && activeTab === "menu" && (
        <div className="fixed bottom-3 left-0 right-0 z-30 px-3.5 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full rounded-2xl bg-orange-600 text-white px-4 py-3.5 shadow-lg flex items-center justify-between hover:bg-orange-700 transition"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShoppingBag className="h-4 w-4" />
              <span>
                {cartSummary.count} {t.itemsCount} •{" "}
                {formatPaise(cartSummary.totalPaise, currency)}
              </span>
            </div>
            <span className="text-xs font-bold uppercase tracking-wide">
              {t.viewCart} →
            </span>
          </button>
        </div>
      )}

      {/* Item Detail Sheet Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <VegMarker isVeg={detailItem.is_veg} />
                <h3 className="text-base font-bold text-stone-900">
                  {detailItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={detailItem.photo_url || "/menu-placeholder.svg"}
              alt={detailItem.name}
              className="w-full h-44 rounded-2xl object-cover bg-orange-50"
            />

            <div>
              <p className="text-base font-bold text-stone-900">
                {formatPaise(detailItem.price_paise, currency)}
              </p>
              {detailItem.description && (
                <p className="text-xs text-stone-600 mt-1">
                  {detailItem.description}
                </p>
              )}
              {detailItem.allergens && (
                <p className="text-xs text-stone-500 mt-1.5">
                  {t.allergensPrefix} {detailItem.allergens}
                </p>
              )}
            </div>

            {detailItem.item_options && detailItem.item_options.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-stone-700">
                  {t.addonsHeading}
                </h4>
                {detailItem.item_options.map((opt) => {
                  const checked = detailOptionIds.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2.5 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-stone-800">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setDetailOptionIds((prev) => [...prev, opt.id]);
                            } else {
                              setDetailOptionIds((prev) =>
                                prev.filter((id) => id !== opt.id)
                              );
                            }
                          }}
                          className="rounded border-stone-300 text-orange-600 focus:ring-orange-500"
                        />
                        {opt.name}
                      </span>
                      <span className="text-stone-600 font-semibold">
                        +{formatPaise(opt.price_paise, currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                {t.itemNotesLabel}
              </label>
              <textarea
                rows={2}
                value={detailNotes}
                onChange={(e) => setDetailNotes(e.target.value)}
                placeholder={t.itemNotesPlaceholder}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            {restaurant.ordering_enabled && (
              <button
                type="button"
                onClick={addConfiguredItem}
                className="w-full py-3 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700"
              >
                {t.addToCart}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">{t.cartTitle}</h3>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">
                {t.cartEmpty}
              </p>
            ) : (
              <>
                <div className="space-y-3">
                  {cart.map((line) => {
                    const optSum = line.selectedOptions.reduce(
                      (s, o) => s + o.price_paise,
                      0
                    );
                    const lineTotal = (line.item.price_paise + optSum) * line.quantity;

                    return (
                      <div
                        key={line.key}
                        className="flex items-start justify-between gap-2 border-b border-stone-100 pb-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VegMarker isVeg={line.item.is_veg} />
                            <p className="text-xs font-bold text-stone-900 truncate">
                              {line.item.name}
                            </p>
                          </div>
                          {line.selectedOptions.length > 0 && (
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              + {line.selectedOptions.map((o) => o.name).join(", ")}
                            </p>
                          )}
                          {line.notes && (
                            <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                              Note: {line.notes}
                            </p>
                          )}
                          <p className="text-xs font-semibold text-stone-700 mt-1">
                            {formatPaise(lineTotal, currency)}
                          </p>
                        </div>

                        <div className="inline-flex items-center rounded-lg border border-orange-500 text-orange-600 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartLineQty(line.key, -1)}
                            className="p-1.5 hover:bg-orange-50"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2 text-xs font-bold">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartLineQty(line.key, 1)}
                            className="p-1.5 hover:bg-orange-50"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {t.orderNotesLabel}
                  </label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder={t.orderNotesPlaceholder}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="rounded-xl bg-stone-50 p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>{t.subtotal}</span>
                    <span>{formatPaise(cartSummary.subtotalPaise, currency)}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {t.tax} ({restaurant.tax_percent}%)
                    </span>
                    <span>{formatPaise(cartSummary.taxPaise, currency)}</span>
                  </div>
                  {cartSummary.serviceChargePaise > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>
                        {t.serviceCharge} ({restaurant.service_charge_percent}%)
                      </span>
                      <span>
                        {formatPaise(cartSummary.serviceChargePaise, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-stone-900 pt-1.5 border-t border-stone-200">
                    <span>{t.total}</span>
                    <span>{formatPaise(cartSummary.totalPaise, currency)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={handlePlaceOrder}
                  className="w-full py-3.5 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submittingOrder && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submittingOrder ? t.placingOrder : t.placeOrder}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Need Help? Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">{t.helpTitle}</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {t.helpQuickChoices.map((choice) => {
                const selected = helpCategory === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setHelpCategory(choice)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      selected
                        ? "bg-orange-600 text-white border-orange-600"
                        : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                {t.helpMessageLabel}
              </label>
              <textarea
                rows={3}
                value={helpMessage}
                onChange={(e) => setHelpMessage(e.target.value)}
                placeholder={t.helpMessagePlaceholder}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <button
              type="button"
              disabled={busyAction === "help"}
              onClick={async () => {
                setBusyAction("help");
                try {
                  const res = await fetch("/api/guest/help", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      tableToken,
                      category: helpCategory || "General",
                      message: helpMessage,
                    }),
                  });
                  if (res.ok) {
                    setHelpOpen(false);
                    showToast(t.helpSentToast);
                    await fetchBootstrap();
                  } else {
                    setErrorBanner(t.genericError);
                  }
                } finally {
                  setBusyAction(null);
                }
              }}
              className="w-full py-3 rounded-xl bg-stone-900 text-white text-sm font-bold hover:bg-stone-800 disabled:opacity-60"
            >
              {t.sendHelpRequest}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

