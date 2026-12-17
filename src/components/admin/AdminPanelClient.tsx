"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChefHat,
  Clock,
  LayoutDashboard,
  LogOut,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatPaise } from "@/lib/money";
import { computeRemainingSeconds, formatCountdown } from "@/lib/timers";
import type {
  DiningTable,
  HelpRequest,
  MenuCategory,
  MenuItem,
  Order,
  OrderStatus,
  Restaurant,
  StaffCall,
  StaffMember,
  StaffRole,
  SubscriptionAccessInfo,
  TableSession,
} from "@/lib/types";
import { TablesQrManager } from "./TablesQrManager";
import { MenuManager } from "./MenuManager";

type AdminTab =
  | "dashboard"
  | "orders"
  | "tables"
  | "menu"
  | "calls"
  | "staff"
  | "settings";

interface OverviewPayload {
  restaurant: Restaurant;
  subscription: SubscriptionAccessInfo;
  role: StaffRole;
  tables: DiningTable[];
  categories: MenuCategory[];
  items: MenuItem[];
  orders: Order[];
  openSessions: TableSession[];
  calls: StaffCall[];
  helpRequests: HelpRequest[];
  team: StaffMember[];
}

export function AdminPanelClient({
  initialRestaurantId,
  userEmail,
}: {
  initialRestaurantId: string;
  userEmail: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [tab, setTab] = useState<AdminTab>("dashboard");
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Order filters & cancel state
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tableFilter, setTableFilter] = useState<string>("all");
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // Staff invite form
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRole>("kitchen");
  const [staffMsg, setStaffMsg] = useState<string | null>(null);

  // Settings form state
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/login?redirect=/admin");
      return;
    }
    if (!res.ok) return;
    const payload = (await res.json()) as OverviewPayload;
    setData(payload);
  }, [router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => clearTimeout(id);
  }, [loadOverview]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`admin-pg:${initialRestaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${initialRestaurantId}`,
        },
        () => loadOverview()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff_calls",
          filter: `restaurant_id=eq.${initialRestaurantId}`,
        },
        () => loadOverview()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tables",
          filter: `restaurant_id=eq.${initialRestaurantId}`,
        },
        () => loadOverview()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menu_items",
          filter: `restaurant_id=eq.${initialRestaurantId}`,
        },
        () => loadOverview()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "help_requests",
          filter: `restaurant_id=eq.${initialRestaurantId}`,
        },
        () => loadOverview()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [initialRestaurantId, loadOverview]);

  const todayStats = useMemo(() => {
    if (!data) {
      return { orderCount: 0, salesPaise: 0, openTables: 0, soldOutCount: 0 };
    }
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayOrders = data.orders.filter(
      (o) => new Date(o.created_at) >= startOfDay && o.status !== "cancelled"
    );
    const salesPaise = todayOrders.reduce((s, o) => s + (o.total_paise ?? 0), 0);
    const soldOutCount = data.items.filter((i) => !i.is_available).length;
    return {
      orderCount: todayOrders.length,
      salesPaise,
      openTables: data.openSessions.length,
      soldOutCount,
    };
  }, [data]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    return data.orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (tableFilter !== "all" && o.table_id !== tableFilter) return false;
      return true;
    });
  }, [data, statusFilter, tableFilter]);

  async function adjustTimer(
    orderId: string,
    action: "add_minutes" | "remove_minutes" | "pause" | "resume" | "reset",
    minutes?: number
  ) {
    await fetch(`/api/staff/orders/${orderId}/timer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, minutes }),
    });
    await loadOverview();
  }

  async function changeOrderStatus(orderId: string, status: OrderStatus, reason?: string) {
    await fetch(`/api/staff/orders/${orderId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, cancelReason: reason }),
    });
    setCancelOrderId(null);
    setCancelReason("");
    await loadOverview();
  }

  async function markCallDone(callId: string) {
    await fetch(`/api/staff/calls/${callId}/done`, { method: "POST" });
    await loadOverview();
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setStaffMsg(null);
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: staffName,
        email: staffEmail,
        password: staffPassword,
        role: staffRole,
      }),
    });
    const out = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStaffMsg(out.error || "Could not add staff member.");
      return;
    }
    setStaffName("");
    setStaffEmail("");
    setStaffPassword("");
    setStaffMsg("Staff member added!");
    await loadOverview();
  }

  async function handleRemoveStaff(id: string) {
    await fetch(`/api/admin/staff/${id}`, { method: "DELETE" });
    await loadOverview();
  }

  async function handleSaveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data) return;
    const formData = new FormData(e.currentTarget);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(formData.get("name") ?? ""),
        logo_url: String(formData.get("logo_url") ?? "") || null,
        currency: String(formData.get("currency") ?? "INR"),
        tax_percent: Number(formData.get("tax_percent") ?? 5),
        service_charge_percent: Number(formData.get("service_charge_percent") ?? 0),
        default_prep_minutes: Number(formData.get("default_prep_minutes") ?? 15),
        ordering_enabled: formData.get("ordering_enabled") === "on",
        timer_visible_to_guest: formData.get("timer_visible_to_guest") === "on",
      }),
    });
    if (res.ok) {
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
      await loadOverview();
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-sm text-stone-500">
        Loading admin panel...
      </div>
    );
  }

  const { restaurant, subscription, role } = data;
  const openCallsCount = data.calls.filter((c) => c.status === "open").length;
  const openHelpCount = (data.helpRequests ?? []).filter(
    (h) => h.status === "open"
  ).length;
  const totalOpenRequests = openCallsCount + openHelpCount;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "orders", label: "Orders & Timers", icon: ShoppingBag },
    { id: "tables", label: "Tables & QR", icon: QrCode },
    { id: "menu", label: "Menu", icon: UtensilsCrossed },
    { id: "calls", label: "Calls & Help", icon: BellRing, badge: totalOpenRequests },
    { id: "staff", label: "Staff Team", icon: Users },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-stone-900">
              {restaurant.name} — Admin
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                subscription.isBlocked
                  ? "bg-red-100 text-red-700"
                  : subscription.isOverdue
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {subscription.planName} • {subscription.status}
            </span>
          </div>
          <p className="text-xs text-stone-500">
            Signed in as {userEmail} ({role})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/kitchen"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ChefHat className="h-4 w-4" /> Kitchen Display
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </header>

      {/* Nav Tabs */}
      <nav className="bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center gap-1 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-semibold border-b-2 transition ${
                active
                  ? "border-orange-600 text-orange-700"
                  : "border-transparent text-stone-600 hover:text-stone-900"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        {subscription.isOverdue && !subscription.isBlocked && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-950">
                Subscription Payment Overdue
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Your {subscription.planName} plan is marked overdue. Please settle
                your renewal with the platform owner to avoid service interruption.
              </p>
            </div>
          </div>
        )}

        {subscription.isBlocked ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center max-w-xl mx-auto space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              Subscription {subscription.status.toUpperCase()} — Features Blocked
            </h2>
            <p className="text-sm text-stone-600">{subscription.blockReason}</p>
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs text-stone-600">
              Plan: <strong>{subscription.planName}</strong> • Status:{" "}
              <strong className="uppercase">{subscription.status}</strong>
              {subscription.renewAt && (
                <>
                  {" "}
                  • Renew date:{" "}
                  <strong>
                    {new Date(subscription.renewAt).toLocaleDateString()}
                  </strong>
                </>
              )}
            </div>
          </div>
        ) : (
          <>
        {/* DASHBOARD */}
        {tab === "dashboard" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Subscription Plan
                </p>
                <p className="text-base font-bold text-stone-900 mt-0.5">
                  {subscription.planName} ({subscription.status.toUpperCase()})
                </p>
                {subscription.renewAt && (
                  <p className="text-xs text-stone-500">
                    Renews on{" "}
                    {new Date(subscription.renewAt).toLocaleDateString()}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <div className="rounded-xl bg-stone-50 border border-stone-200 px-3 py-2">
                  Tables:{" "}
                  <strong>
                    {data.tables.length} / {subscription.maxTables}
                  </strong>
                </div>
                <div className="rounded-xl bg-stone-50 border border-stone-200 px-3 py-2">
                  Staff:{" "}
                  <strong>
                    {data.team.length} / {subscription.maxStaff}
                  </strong>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-xs text-stone-500">Today&apos;s Orders</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">
                  {todayStats.orderCount}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-xs text-stone-500">Today&apos;s Sales</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">
                  {formatPaise(todayStats.salesPaise, restaurant.currency)}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-xs text-stone-500">Open Tables</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">
                  {todayStats.openTables}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-xs text-stone-500">Sold-Out Items</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">
                  {todayStats.soldOutCount}
                </p>
              </div>
            </div>

            {openCallsCount > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                <h2 className="text-sm font-bold text-amber-950">
                  Active Waiter &amp; Bill Requests ({openCallsCount})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {data.calls
                    .filter((c) => c.status === "open")
                    .map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-white border border-amber-200 px-3 py-2 text-xs flex items-center gap-2"
                      >
                        <span className="font-bold">
                          {c.table?.label || `Table ${c.table?.number ?? "?"}`}
                        </span>
                        <span className="uppercase text-amber-700 font-semibold">
                          {c.type}
                        </span>
                        <button
                          type="button"
                          onClick={() => markCallDone(c.id)}
                          className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-semibold"
                        >
                          Done
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ORDERS & TIMERS */}
        {tab === "orders" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-stone-900">
                Orders &amp; Live Timers
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="received">Received</option>
                  <option value="accepted">Accepted</option>
                  <option value="preparing">Preparing</option>
                  <option value="ready">Ready</option>
                  <option value="served">Served</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <select
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="all">All Tables</option>
                  {data.tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const remSec = computeRemainingSeconds(order, nowMs);
                const isLive =
                  order.status !== "served" && order.status !== "cancelled";

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-stone-900">
                            {order.table?.label || "Table"} • {order.order_number}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-stone-100 text-stone-700">
                            {order.status}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {new Date(order.created_at).toLocaleString()} •{" "}
                          <span className="font-semibold text-stone-800">
                            {formatPaise(order.total_paise, restaurant.currency)}
                          </span>
                        </p>
                      </div>

                      {/* Status Selector & Cancel */}
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={order.status}
                          onChange={(e) => {
                            const val = e.target.value as OrderStatus;
                            if (val === "cancelled") {
                              setCancelOrderId(order.id);
                            } else {
                              changeOrderStatus(order.id, val);
                            }
                          }}
                          className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value="received">Received</option>
                          <option value="accepted">Accepted</option>
                          <option value="preparing">Preparing</option>
                          <option value="ready">Ready</option>
                          <option value="served">Served</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="text-xs text-stone-700 space-y-1">
                      {(order.order_items ?? []).map((oi) => (
                        <div key={oi.id}>
                          {oi.quantity}× {oi.name_snapshot}
                          {oi.notes ? (
                            <span className="ml-2 font-bold text-amber-800">
                              ({oi.notes})
                            </span>
                          ) : null}
                        </div>
                      ))}
                      {order.notes && (
                        <p className="font-bold text-amber-800">
                          Order note: {order.notes}
                        </p>
                      )}
                      {order.cancel_reason && (
                        <p className="text-red-600">
                          Cancelled: {order.cancel_reason}
                        </p>
                      )}
                    </div>

                    {/* Live Timer Controls */}
                    {isLive && (
                      <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                          <Clock className="h-4 w-4 text-orange-600" />
                          {order.timer_paused ? (
                            <span className="text-amber-700">
                              Paused at {formatCountdown(remSec)}
                            </span>
                          ) : (
                            <span className="font-mono">
                              Remaining: {formatCountdown(remSec)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustTimer(order.id, "add_minutes", 5)}
                            className="px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                          >
                            +5m
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustTimer(order.id, "remove_minutes", 5)}
                            className="px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                          >
                            -5m
                          </button>
                          {order.timer_paused ? (
                            <button
                              type="button"
                              onClick={() => adjustTimer(order.id, "resume")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                            >
                              <Play className="h-3 w-3" /> Resume
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => adjustTimer(order.id, "pause")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-xs font-semibold"
                            >
                              <Pause className="h-3 w-3" /> Pause
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => adjustTimer(order.id, "reset")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TABLES & QR */}
        {tab === "tables" && (
          <TablesQrManager
            restaurantName={restaurant.name}
            tables={data.tables}
            openSessions={data.openSessions}
            onRefresh={loadOverview}
          />
        )}

        {/* MENU */}
        {tab === "menu" && (
          <MenuManager
            currency={restaurant.currency}
            categories={data.categories}
            items={data.items}
            onRefresh={loadOverview}
          />
        )}

        {/* STAFF CALLS & HELP REQUESTS */}
        {tab === "calls" && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-stone-900">
                Waiter &amp; Bill Requests
              </h2>
              <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
                {data.calls.length === 0 ? (
                  <p className="p-6 text-center text-xs text-stone-500">
                    No waiter or bill requests yet.
                  </p>
                ) : (
                  data.calls.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-stone-900">
                          {c.table?.label || "Table"} —{" "}
                          <span className="uppercase">
                            {c.type === "bill" ? "Bill Request" : "Call Waiter"}
                          </span>
                        </p>
                        <p className="text-xs text-stone-500">
                          {new Date(c.created_at).toLocaleTimeString()}
                        </p>
                      </div>
                      {c.status === "open" ? (
                        <button
                          type="button"
                          onClick={() => markCallDone(c.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Done
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-stone-400">
                          Done
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-bold text-stone-900">
                Guest Help Requests
              </h2>
              <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
                {(data.helpRequests ?? []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-stone-500">
                    No help requests yet.
                  </p>
                ) : (
                  (data.helpRequests ?? []).map((h) => (
                    <div
                      key={h.id}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-stone-900">
                          {h.table?.label || "Table"} — {h.category}
                        </p>
                        {h.message && (
                          <p className="text-xs text-stone-700 mt-0.5">
                            {h.message}
                          </p>
                        )}
                        <p className="text-xs text-stone-500 mt-0.5">
                          {new Date(h.created_at).toLocaleTimeString()}
                        </p>
                      </div>
                      {h.status === "open" ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/staff/help/${h.id}/resolve`, {
                              method: "POST",
                            });
                            await loadOverview();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Resolve
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-stone-400">
                          Resolved
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* STAFF TEAM */}
        {tab === "staff" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-stone-900">Staff Accounts</h2>
              <p className="text-xs text-stone-600">
                Owner, Manager, and Kitchen roles control what screens each person can
                open.
              </p>
            </div>

            {role === "owner" ? (
              <form
                onSubmit={handleAddStaff}
                className="rounded-2xl border border-stone-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Chef Arjun"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="kitchen@bistro.com"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Role
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  >
                    <option value="kitchen">Kitchen</option>
                    <option value="manager">Manager</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  <UserPlus className="h-4 w-4" /> Add Staff
                </button>
              </form>
            ) : (
              <p className="text-xs text-stone-500">
                Only Owners can add or remove staff accounts.
              </p>
            )}

            {staffMsg && (
              <p className="text-xs font-semibold text-orange-700">{staffMsg}</p>
            )}

            <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
              {data.team.map((member) => (
                <div
                  key={member.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {member.full_name || member.email}
                    </p>
                    <p className="text-xs text-stone-500">{member.email}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase bg-stone-100 text-stone-700">
                      {member.role}
                    </span>
                    {role === "owner" && member.email !== userEmail && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStaff(member.id)}
                        className="p-1.5 text-stone-400 hover:text-red-600"
                        title="Remove staff"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Restaurant Settings
            </h2>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Restaurant Name
              </label>
              <input
                name="name"
                type="text"
                required
                defaultValue={restaurant.name}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Logo URL (optional)
              </label>
              <input
                name="logo_url"
                type="text"
                defaultValue={restaurant.logo_url ?? ""}
                placeholder="https://..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Currency
                </label>
                <input
                  name="currency"
                  type="text"
                  defaultValue={restaurant.currency}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Tax %
                </label>
                <input
                  name="tax_percent"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  defaultValue={restaurant.tax_percent}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Service Charge %
                </label>
                <input
                  name="service_charge_percent"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  defaultValue={restaurant.service_charge_percent}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Default Prep (m)
                </label>
                <input
                  name="default_prep_minutes"
                  type="number"
                  min={1}
                  max={180}
                  defaultValue={restaurant.default_prep_minutes}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <input
                  name="ordering_enabled"
                  type="checkbox"
                  defaultChecked={restaurant.ordering_enabled}
                />
                Ordering Enabled (guests can submit new orders)
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <input
                  name="timer_visible_to_guest"
                  type="checkbox"
                  defaultChecked={restaurant.timer_visible_to_guest}
                />
                Show Prep Countdown Timer to Guests
              </label>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
              >
                Save Settings
              </button>
              {settingsSaved && (
                <span className="text-xs font-semibold text-emerald-700">
                  Settings saved!
                </span>
              )}
            </div>
          </form>
        )}
          </>
        )}
      </main>

      {/* Cancel Order Reason Modal */}
      {cancelOrderId && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setCancelOrderId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-stone-900">
              Cancel Order — Reason Required
            </h3>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Item out of stock, guest requested change"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOrderId(null)}
                className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!cancelReason.trim()}
                onClick={() =>
                  changeOrderStatus(cancelOrderId, "cancelled", cancelReason)
                }
                className="px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

