"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatPaise, paiseToRupeesString, rupeesInputToPaise } from "@/lib/money";
import type {
  Restaurant,
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
} from "@/lib/types";

interface PlatformRestaurantRow extends Restaurant {
  table_count: number;
  item_count: number;
  order_count: number;
  staff_count: number;
  subscription: (Subscription & { subscription_plans?: SubscriptionPlan | null }) | null;
  effective_status: string;
}

interface PlatformTotals {
  totalRestaurants: number;
  activeCount: number;
  trialCount: number;
  overdueCount: number;
  blockedCount: number;
  totalOrders: number;
  estimatedMrrPaise: number;
}

const SAMPLE_CSV = `category,name,description,price_inr,is_veg,spice_level,allergens,prep_minutes
Starters,Masala Papad,Roasted lentil crisp topped with spiced onions and tomatoes,79,true,mild,,5
Starters,Paneer Chilli,Wok-tossed cottage cheese with bell peppers and soy chilli glaze,259,true,medium,Dairy,12
Mains,Veg Dum Biryani,Aromatic basmati rice cooked with spiced vegetables and saffron,289,true,medium,Dairy,18
Mains,Chicken Tikka Masala,Char-grilled chicken simmered in spiced tomato gravy,359,false,medium,Dairy,18
Breads,Butter Garlic Naan,Clay-oven naan brushed with garlic butter,85,true,none,Gluten Dairy,8
Drinks,Cold Coffee,Chilled creamy blended espresso shake,139,true,none,Dairy,5`;

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800",
  trial: "bg-sky-100 text-sky-800",
  overdue: "bg-amber-100 text-amber-800",
  expired: "bg-red-100 text-red-700",
  suspended: "bg-red-100 text-red-700",
  none: "bg-stone-100 text-stone-600",
};

export function PlatformClient({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<"restaurants" | "onboard" | "plans">("restaurants");
  const [restaurants, setRestaurants] = useState<PlatformRestaurantRow[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [totals, setTotals] = useState<PlatformTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edit restaurant state
  const [editingRestId, setEditingRestId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");

  // Per-restaurant subscription draft
  const [subDrafts, setSubDrafts] = useState<
    Record<string, { planId: string; status: SubscriptionStatus; renewDate: string }>
  >({});

  // Onboard new restaurant state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [taxPercent, setTaxPercent] = useState("5");
  const [serviceChargePercent, setServiceChargePercent] = useState("0");
  const [tableCount, setTableCount] = useState("10");
  const [planId, setPlanId] = useState("");
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>("trial");
  const [renewDays, setRenewDays] = useState("14");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [menuCsv, setMenuCsv] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Plan creation / edit state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState("");
  const [planPrice, setPlanPrice] = useState("999");
  const [planMaxTables, setPlanMaxTables] = useState("10");
  const [planMaxStaff, setPlanMaxStaff] = useState("5");
  const [planFeatures, setPlanFeatures] = useState(
    "QR Table Ordering, Kitchen Display, Waiter & Help Requests"
  );

  const loadAll = useCallback(async () => {
    try {
      const res = await fetch("/api/platform/restaurants", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        restaurants: PlatformRestaurantRow[];
        plans: SubscriptionPlan[];
        totals: PlatformTotals;
      };
      setRestaurants(data.restaurants ?? []);
      setPlans(data.plans ?? []);
      setTotals(data.totals ?? null);

      const drafts: Record<
        string,
        { planId: string; status: SubscriptionStatus; renewDate: string }
      > = {};
      for (const r of data.restaurants ?? []) {
        drafts[r.id] = {
          planId: r.subscription?.plan_id ?? data.plans?.[0]?.id ?? "",
          status: (r.subscription?.status as SubscriptionStatus) ?? "trial",
          renewDate: r.subscription?.renew_at
            ? r.subscription.renew_at.slice(0, 10)
            : new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
        };
      }
      setSubDrafts(drafts);
      if (data.plans?.length && !planId) {
        setPlanId(data.plans[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const filteredRestaurants = useMemo(() => {
    if (statusFilter === "all") return restaurants;
    return restaurants.filter((r) => r.effective_status === statusFilter);
  }, [restaurants, statusFilter]);

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setMenuCsv(reader.result);
    };
    reader.readAsText(file);
  }

  async function handleSaveRestaurantEdit(restId: string) {
    setError(null);
    const res = await fetch(`/api/platform/restaurants/${restId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName, slug: editSlug }),
    });
    if (!res.ok) {
      const out = (await res.json()) as { error?: string };
      setError(out.error || "Failed to update restaurant.");
      return;
    }
    setEditingRestId(null);
    setBanner("Restaurant updated.");
    await loadAll();
  }

  async function handleSaveSubscription(restId: string) {
    setError(null);
    const draft = subDrafts[restId];
    if (!draft) return;
    const res = await fetch(`/api/platform/restaurants/${restId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        plan_id: draft.planId,
        subscription_status: draft.status,
        renew_at: new Date(`${draft.renewDate}T23:59:59Z`).toISOString(),
      }),
    });
    if (!res.ok) {
      const out = (await res.json()) as { error?: string };
      setError(out.error || "Failed to update subscription.");
      return;
    }
    setBanner("Subscription updated.");
    await loadAll();
  }

  async function handleToggleSuspend(r: PlatformRestaurantRow) {
    const next = !r.is_suspended;
    const res = await fetch(`/api/platform/restaurants/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_suspended: next }),
    });
    if (res.ok) {
      setBanner(next ? `Suspended ${r.name}.` : `Unsuspended ${r.name}.`);
      await loadAll();
    }
  }

  async function handleDeleteRestaurant(r: PlatformRestaurantRow) {
    if (
      !confirm(
        `Permanently delete "${r.name}" and all its tables, menu, and orders? This cannot be undone.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/platform/restaurants/${r.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setBanner(`Deleted ${r.name}.`);
      await loadAll();
    }
  }

  async function handleCreateRestaurant(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/platform/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          currency,
          taxPercent: Number(taxPercent),
          serviceChargePercent: Number(serviceChargePercent),
          tableCount: Number(tableCount),
          planId: planId || undefined,
          subscriptionStatus: subStatus,
          renewDays: Number(renewDays),
          ownerName,
          ownerEmail,
          ownerPassword,
          menuCsv,
        }),
      });
      const out = (await res.json()) as {
        error?: string;
        tablesCreated?: number;
        itemsImported?: number;
        restaurant?: { name: string };
      };
      if (!res.ok) {
        setError(out.error || "Failed to create restaurant.");
        return;
      }

      setBanner(
        `Created "${out.restaurant?.name}" with ${out.tablesCreated} tables and ${out.itemsImported} menu items!`
      );
      setName("");
      setSlug("");
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPassword("");
      setMenuCsv("");
      setTab("restaurants");
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      name: planName.trim(),
      monthly_price_paise: rupeesInputToPaise(planPrice),
      max_tables: parseInt(planMaxTables, 10) || 10,
      max_staff: parseInt(planMaxStaff, 10) || 5,
      features: planFeatures
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const url = editingPlanId
      ? `/api/platform/plans/${editingPlanId}`
      : "/api/platform/plans";
    const method = editingPlanId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const out = (await res.json()) as { error?: string };
      setError(out.error || "Failed to save plan.");
      return;
    }

    setEditingPlanId(null);
    setPlanName("");
    setPlanPrice("999");
    setPlanMaxTables("10");
    setPlanMaxStaff("5");
    setBanner("Subscription plan saved.");
    await loadAll();
  }

  async function handleDeletePlan(id: string) {
    const res = await fetch(`/api/platform/plans/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const out = (await res.json()) as { error?: string };
      setError(out.error || "Could not delete plan.");
      return;
    }
    setBanner("Plan deleted.");
    await loadAll();
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="bg-white border-b border-stone-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-amber-600 text-white flex items-center justify-center">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-stone-900">
              Master Admin Panel
            </h1>
            <p className="text-xs text-stone-500">{userEmail} • Platform Owner</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Home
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

      {/* Nav */}
      <nav className="bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center gap-2">
        {(
          [
            { id: "restaurants", label: "Restaurants & Subscriptions" },
            { id: "onboard", label: "Create Restaurant" },
            { id: "plans", label: "Subscription Plans" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-3 text-xs font-semibold border-b-2 transition ${
              tab === item.id
                ? "border-orange-600 text-orange-700"
                : "border-transparent text-stone-600 hover:text-stone-900"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Platform Totals */}
        {totals && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Restaurants</p>
              <p className="text-xl font-bold text-stone-900">
                {totals.totalRestaurants}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Active</p>
              <p className="text-xl font-bold text-emerald-700">
                {totals.activeCount}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Trial</p>
              <p className="text-xl font-bold text-sky-700">{totals.trialCount}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Overdue</p>
              <p className="text-xl font-bold text-amber-700">
                {totals.overdueCount}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Suspended / Expired</p>
              <p className="text-xl font-bold text-red-700">
                {totals.blockedCount}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <p className="text-[11px] text-stone-500">Est. MRR / Orders</p>
              <p className="text-base font-bold text-stone-900">
                {formatPaise(totals.estimatedMrrPaise, "INR")}
              </p>
              <p className="text-[11px] text-stone-500">
                {totals.totalOrders} orders
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
        {banner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        {/* TAB 1: RESTAURANTS & SUBSCRIPTIONS */}
        {tab === "restaurants" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-stone-900">
                Tenants ({filteredRestaurants.length})
              </h2>
              <div className="flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="overdue">Overdue</option>
                  <option value="expired">Expired</option>
                  <option value="suspended">Suspended</option>
                </select>
                <button
                  type="button"
                  onClick={() => setTab("onboard")}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  <Plus className="h-4 w-4" /> New Restaurant
                </button>
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-stone-500">Loading restaurants...</p>
            ) : (
              <div className="space-y-4">
                {filteredRestaurants.map((r) => {
                  const draft = subDrafts[r.id];
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          {editingRestId === r.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                              />
                              <input
                                type="text"
                                value={editSlug}
                                onChange={(e) => setEditSlug(e.target.value)}
                                className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveRestaurantEdit(r.id)}
                                className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-bold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRestId(null)}
                                className="px-2 py-1 text-xs text-stone-500"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-stone-900">
                                {r.name}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                  STATUS_BADGE[r.effective_status] ??
                                  STATUS_BADGE.none
                                }`}
                              >
                                {r.effective_status}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRestId(r.id);
                                  setEditName(r.name);
                                  setEditSlug(r.slug);
                                }}
                                className="text-xs text-orange-600 hover:underline"
                              >
                                Edit
                              </button>
                            </div>
                          )}
                          <p className="text-xs text-stone-500 mt-0.5">
                            /{r.slug} • {r.table_count} tables • {r.staff_count}{" "}
                            staff • {r.item_count} menu items • {r.order_count}{" "}
                            orders
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(r)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                              r.is_suspended
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : "border-amber-300 bg-amber-50 text-amber-900"
                            }`}
                          >
                            {r.is_suspended ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" /> Unsuspend
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" /> Suspend
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRestaurant(r)}
                            className="p-2 rounded-xl border border-stone-200 text-stone-400 hover:text-red-600 hover:border-red-200"
                            title="Delete restaurant"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Manual Subscription Control (Phase-2 Razorpay hook ready) */}
                      {draft && (
                        <div className="pt-3 border-t border-stone-100 flex flex-wrap items-end gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                              Plan
                            </label>
                            <select
                              value={draft.planId}
                              onChange={(e) =>
                                setSubDrafts((prev) => ({
                                  ...prev,
                                  [r.id]: { ...draft, planId: e.target.value },
                                }))
                              }
                              className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
                            >
                              {plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({formatPaise(p.monthly_price_paise, "INR")}/mo)
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                              Subscription Status
                            </label>
                            <select
                              value={draft.status}
                              onChange={(e) =>
                                setSubDrafts((prev) => ({
                                  ...prev,
                                  [r.id]: {
                                    ...draft,
                                    status: e.target.value as SubscriptionStatus,
                                  },
                                }))
                              }
                              className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="trial">Trial</option>
                              <option value="active">Active</option>
                              <option value="overdue">Overdue</option>
                              <option value="expired">Expired</option>
                              <option value="suspended">Suspended</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                              Renew Date
                            </label>
                            <input
                              type="date"
                              value={draft.renewDate}
                              onChange={(e) =>
                                setSubDrafts((prev) => ({
                                  ...prev,
                                  [r.id]: { ...draft, renewDate: e.target.value },
                                }))
                              }
                              className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSaveSubscription(r.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800"
                          >
                            Update Plan &amp; Status
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CREATE RESTAURANT */}
        {tab === "onboard" && (
          <section className="bg-white rounded-2xl border border-stone-200 p-5 max-w-3xl space-y-4">
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Create New Restaurant
              </h2>
              <p className="text-xs text-stone-600">
                Creates an isolated tenant with an owner login, subscription plan,
                default tables with QR tokens, and optional CSV menu import.
              </p>
            </div>

            <form onSubmit={handleCreateRestaurant} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Restaurant Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Bombay Tandoor House"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Slug (optional)
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="bombay-tandoor"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Tax %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Service %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={serviceChargePercent}
                    onChange={(e) => setServiceChargePercent(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Default Tables
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={tableCount}
                    onChange={(e) => setTableCount(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Subscription Plan
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatPaise(p.monthly_price_paise, "INR")}/mo)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={subStatus}
                    onChange={(e) =>
                      setSubStatus(e.target.value as SubscriptionStatus)
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Days Until Renew
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={renewDays}
                    onChange={(e) => setRenewDays(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Rohan Verma"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Owner Email
                  </label>
                  <input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="rohan@tandoor.com"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Owner Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-stone-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-stone-700">
                    Menu CSV Upload (optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMenuCsv(SAMPLE_CSV)}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Load Sample CSV
                    </button>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-semibold cursor-pointer hover:bg-stone-50">
                      <Upload className="h-3.5 w-3.5" /> Choose .csv
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={menuCsv}
                  onChange={(e) => setMenuCsv(e.target.value)}
                  placeholder="category,name,description,price_inr,is_veg,spice_level,allergens,prep_minutes"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-[11px] font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {submitting ? "Creating Restaurant..." : "Create Restaurant"}
              </button>
            </form>
          </section>
        )}

        {/* TAB 3: SUBSCRIPTION PLANS */}
        {tab === "plans" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSavePlan}
              className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit"
            >
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-orange-600" />
                <h2 className="text-base font-bold text-stone-900">
                  {editingPlanId ? "Edit Plan" : "Create Subscription Plan"}
                </h2>
              </div>
              <p className="text-[11px] text-stone-500">
                Manual subscription management is active. Automated Razorpay
                recurring billing is marked as a Phase-2 hook.
              </p>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Plan Name
                </label>
                <input
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Growth"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Price (₹/mo)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={planPrice}
                    onChange={(e) => setPlanPrice(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Max Tables
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={planMaxTables}
                    onChange={(e) => setPlanMaxTables(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Max Staff
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={planMaxStaff}
                    onChange={(e) => setPlanMaxStaff(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Features (comma-separated)
                </label>
                <textarea
                  rows={2}
                  value={planFeatures}
                  onChange={(e) => setPlanFeatures(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  {editingPlanId ? "Save Plan" : "Create Plan"}
                </button>
                {editingPlanId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPlanId(null);
                      setPlanName("");
                    }}
                    className="px-3 py-2 text-xs text-stone-600"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-stone-900">
                        {p.name}
                      </h3>
                      <span className="text-sm font-bold text-orange-700">
                        {formatPaise(p.monthly_price_paise, "INR")}/mo
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-1">
                      Up to <strong>{p.max_tables}</strong> tables •{" "}
                      <strong>{p.max_staff}</strong> staff accounts
                    </p>
                    {Array.isArray(p.features) && p.features.length > 0 && (
                      <p className="text-xs text-stone-500 mt-1">
                        {p.features.join(" • ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlanId(p.id);
                        setPlanName(p.name);
                        setPlanPrice(paiseToRupeesString(p.monthly_price_paise));
                        setPlanMaxTables(String(p.max_tables));
                        setPlanMaxStaff(String(p.max_staff));
                        setPlanFeatures(
                          Array.isArray(p.features) ? p.features.join(", ") : ""
                        );
                      }}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(p.id)}
                      className="p-1.5 text-stone-400 hover:text-red-600"
                      title="Delete plan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
