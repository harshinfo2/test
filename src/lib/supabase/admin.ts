import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

export function getAdminSupabase(): SupabaseClient {
  if (adminClient) return adminClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"
    );
  }

  adminClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return adminClient;
}

/**
 * Broadcasts a realtime update via Supabase Realtime HTTP API so guest pages
 * update immediately without requiring anon SELECT RLS policies on private tables.
 */
export async function broadcastRealtime(
  topic: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return;

  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic,
            event,
            payload,
          },
        ],
      }),
    });
  } catch (err) {
    console.error("Realtime broadcast error:", err);
  }
}

export async function broadcastTableEvent(
  tableId: string,
  restaurantId: string,
  event: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  await Promise.all([
    broadcastRealtime(`guest-table:${tableId}`, event, payload),
    broadcastRealtime(`guest-restaurant:${restaurantId}`, event, payload),
  ]);
}

