import type { Order } from "./types";

export function computeRemainingSeconds(order: Pick<Order, "promised_at" | "timer_paused" | "timer_remaining_seconds" | "status">, nowMs: number): number {
  if (order.status === "served" || order.status === "cancelled") {
    return 0;
  }
  if (order.timer_paused) {
    return Math.max(0, Math.trunc(order.timer_remaining_seconds ?? 0));
  }
  const promisedMs = new Date(order.promised_at).getTime();
  const diffSec = Math.ceil((promisedMs - nowMs) / 1000);
  return Math.max(0, diffSec);
}

export function isOrderLate(
  order: Pick<Order, "promised_at" | "timer_paused" | "timer_remaining_seconds" | "status">,
  nowMs: number
): boolean {
  if (order.status === "served" || order.status === "cancelled" || order.status === "ready") {
    return false;
  }
  if (order.timer_paused) {
    return (order.timer_remaining_seconds ?? 0) <= 0;
  }
  return new Date(order.promised_at).getTime() < nowMs;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.trunc(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatElapsedSince(isoDate: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

