"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChefHat,
  Clock,
  LogOut,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  computeRemainingSeconds,
  formatCountdown,
  formatElapsedSince,
  isOrderLate,
} from "@/lib/timers";
import type {
  HelpRequest,
  Order,
  OrderStatus,
  StaffCall,
  StaffRole,
  SubscriptionAccessInfo,
} from "@/lib/types";

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.18, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.36);
    });
  } catch {
    // Ignore audio context autoplay blocks before interaction
  }
}

const KITCHEN_ACTIONS: Array<{ status: OrderStatus; label: string }> = [
  { status: "accepted", label: "Accept" },
  { status: "preparing", label: "Preparing" },
  { status: "ready", label: "Ready" },
  { status: "served", label: "Served" },
];

export function KitchenDisplayClient({
  restaurantId,
  restaurantName,
  role,
  userEmail,
}: {
  restaurantId: string;
  restaurantName: string;
  role: StaffRole;
  userEmail: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [calls, setCalls] = useState<StaffCall[]>([]);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionAccessInfo | null>(null);
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);

  const loadQueue = useCallback(async () => {
    const res = await fetch("/api/kitchen/orders", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/login?redirect=/kitchen");
      return;
    }
    if (!res.ok) return;
    const payload = (await res.json()) as {
      subscription?: SubscriptionAccessInfo;
      orders: Order[];
      calls: StaffCall[];
      helpRequests?: HelpRequest[];
    };

    const incomingIds = new Set(payload.orders.map((o) => o.id));
    if (seenOrderIdsRef.current !== null) {
      const hasNewOrder = payload.orders.some(
        (o) => !seenOrderIdsRef.current!.has(o.id)
      );
      if (hasNewOrder && !muted) {
        playChime();
      }
    }
    seenOrderIdsRef.current = incomingIds;
    setSubscription(payload.subscription ?? null);
    setOrders(payload.orders);
    setCalls(payload.calls);
    setHelpRequests(payload.helpRequests ?? []);
  }, [muted, router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => clearTimeout(id);
  }, [loadQueue]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const pgChannel = supabase
      .channel(`kitchen-pg:${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => loadQueue()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "order_items",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => loadQueue()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "staff_calls",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => loadQueue()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "help_requests",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => loadQueue()
      )
      .subscribe();

    const broadcastChannel = supabase
      .channel(`guest-restaurant:${restaurantId}`)
      .on("broadcast", { event: "*" }, () => loadQueue())
      .subscribe();

    const pollId = setInterval(loadQueue, 10000);

    return () => {
      clearInterval(pollId);
      supabase.removeChannel(pgChannel);
      supabase.removeChannel(broadcastChannel);
    };
  }, [restaurantId, loadQueue]);

  async function updateStatus(orderId: string, status: OrderStatus) {
    setBusyId(`${orderId}:${status}`);
    try {
      const res = await fetch(`/api/staff/orders/${orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await loadQueue();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function markCallDone(callId: string) {
    setBusyId(callId);
    try {
      const res = await fetch(`/api/staff/calls/${callId}/done`, {
        method: "POST",
      });
      if (res.ok) {
        await loadQueue();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-stone-900 border-b border-stone-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
            <ChefHat className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-white">{restaurantName}</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live KDS
              </span>
            </div>
            <p className="text-xs text-stone-400">
              {orders.length} open order{orders.length === 1 ? "" : "s"} • {userEmail}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (!nextMuted) playChime();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
              muted
                ? "bg-stone-800 border-stone-700 text-stone-300"
                : "bg-emerald-600 border-emerald-500 text-white"
            }`}
          >
            {muted ? (
              <>
                <VolumeX className="h-4 w-4" /> Muted
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" /> Sound On
              </>
            )}
          </button>

          {(role === "owner" || role === "manager") && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-stone-800 border border-stone-700 text-stone-200 hover:bg-stone-700"
            >
              <Settings className="h-4 w-4" /> Admin
            </Link>
          )}

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-stone-800 border border-stone-700 text-stone-300 hover:bg-stone-700"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </header>

      {/* Open Waiter / Bill Calls & Help Requests Strip */}
      {(calls.length > 0 || helpRequests.length > 0) && (
        <div className="bg-amber-950/60 border-b border-amber-800/70 px-4 py-2.5 flex items-center gap-3 overflow-x-auto">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-300 shrink-0">
            <BellRing className="h-4 w-4" /> Requests (
            {calls.length + helpRequests.length}):
          </span>
          {calls.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-900/60 border border-amber-700 px-3 py-1.5 text-xs shrink-0"
            >
              <span className="font-bold text-white">
                {c.table?.label || `Table ${c.table?.number ?? "?"}`}
              </span>
              <span className="text-amber-200 uppercase font-semibold">
                {c.type === "bill" ? "Bill Requested" : "Waiter Call"}
              </span>
              <button
                type="button"
                disabled={busyId === c.id}
                onClick={() => markCallDone(c.id)}
                className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                <Check className="h-3 w-3" /> Done
              </button>
            </div>
          ))}
          {helpRequests.map((h) => (
            <div
              key={h.id}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-950/80 border border-orange-700 px-3 py-1.5 text-xs shrink-0"
            >
              <span className="font-bold text-white">
                {h.table?.label || `Table ${h.table?.number ?? "?"}`}
              </span>
              <span className="text-orange-200 font-semibold">
                {h.category}
                {h.message ? `: ${h.message}` : ""}
              </span>
              <button
                type="button"
                disabled={busyId === h.id}
                onClick={async () => {
                  setBusyId(h.id);
                  try {
                    await fetch(`/api/staff/help/${h.id}/resolve`, {
                      method: "POST",
                    });
                    await loadQueue();
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                <Check className="h-3 w-3" /> Resolve
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Landscape Tablet Grid */}
      <main className="flex-1 p-4">
        {subscription?.isBlocked ? (
          <div className="h-full min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
            <div className="max-w-md rounded-2xl border border-red-700 bg-red-950/60 p-6 space-y-2">
              <AlertTriangle className="h-10 w-10 text-red-400 mx-auto" />
              <h2 className="text-lg font-bold text-white">
                Subscription {subscription.status.toUpperCase()}
              </h2>
              <p className="text-sm text-red-200">{subscription.blockReason}</p>
            </div>
          </div>
        ) : orders.length === 0 ? (
          <div className="h-full min-h-[60vh] flex flex-col items-center justify-center text-stone-500">
            <ChefHat className="h-12 w-12 mb-3 opacity-40" />
            <p className="text-base font-semibold">All caught up — no open orders</p>
            <p className="text-xs mt-1">
              New guest orders will appear here automatically with a sound alert.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
            {orders.map((order) => {
              const late = isOrderLate(order, nowMs);
              const remaining = computeRemainingSeconds(order, nowMs);

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border-2 p-4 flex flex-col gap-3 shadow-lg transition ${
                    late
                      ? "border-red-500 bg-red-950/75"
                      : order.status === "ready"
                        ? "border-emerald-500/70 bg-stone-900"
                        : "border-stone-700 bg-stone-900"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-stone-800 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-extrabold text-white">
                          {order.table?.label || `Table ${order.table?.number ?? "?"}`}
                        </span>
                        {late && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                            <AlertTriangle className="h-3 w-3" /> LATE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-400 mt-0.5">
                        {order.order_number} •{" "}
                        {new Date(order.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-bold uppercase bg-stone-800 text-stone-200">
                        {order.status}
                      </span>
                      <p className="text-xs font-mono text-stone-300 mt-1 flex items-center justify-end gap-1">
                        <Clock className="h-3 w-3" />
                        {formatElapsedSince(order.created_at, nowMs)}
                      </p>
                      <p className="text-[11px] font-mono text-stone-400">
                        {order.timer_paused
                          ? `Paused (${formatCountdown(remaining)})`
                          : `ETA ${formatCountdown(remaining)}`}
                      </p>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="space-y-2 flex-1">
                    {(order.order_items ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-stone-950/60 border border-stone-800/80 px-3 py-2"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="text-base font-extrabold text-orange-400">
                            {item.quantity}×
                          </span>
                          <span className="text-sm font-bold text-white">
                            {item.name_snapshot}
                          </span>
                        </div>
                        {item.options_snapshot && item.options_snapshot.length > 0 && (
                          <p className="text-xs text-stone-300 pl-6 mt-0.5">
                            + {item.options_snapshot.map((o) => o.name).join(", ")}
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-xs font-extrabold text-amber-300 bg-amber-950/80 border border-amber-700/70 rounded-lg px-2 py-1 mt-1.5">
                            NOTE: {item.notes}
                          </p>
                        )}
                      </div>
                    ))}

                    {order.notes && (
                      <div className="rounded-xl bg-amber-950/90 border border-amber-600 px-3 py-2 text-xs font-extrabold text-amber-200">
                        ORDER NOTE: {order.notes}
                      </div>
                    )}
                  </div>

                  {/* Status Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-800">
                    {KITCHEN_ACTIONS.map((act) => {
                      const isCurrent = order.status === act.status;
                      return (
                        <button
                          key={act.status}
                          type="button"
                          disabled={busyId === `${order.id}:${act.status}` || isCurrent}
                          onClick={() => updateStatus(order.id, act.status)}
                          className={`py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                            isCurrent
                              ? "bg-emerald-600 text-white ring-2 ring-emerald-400"
                              : "bg-stone-800 text-stone-100 hover:bg-orange-600 hover:text-white"
                          }`}
                        >
                          {act.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

