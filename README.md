# TableTap QR — Multi-Tenant SaaS Restaurant Ordering Platform

A multi-tenant, subscription-based restaurant QR table ordering SaaS built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (Postgres, Auth, Storage, Realtime), and **Vercel**.

---

## Three Access Levels

1. **Master Admin Panel (`/platform`) — Platform Owner Only**
   - Protected by `PLATFORM_ADMIN_EMAILS`.
   - View platform totals (restaurants, active/trial/overdue/suspended counts, estimated MRR, total orders).
   - Create, edit, suspend/unsuspend, and delete restaurants.
   - Manage subscription plans (`subscription_plans`: name, monthly price, max tables, max staff, features).
   - Manually assign or update each restaurant's plan, status (`trial`, `active`, `overdue`, `expired`, `suspended`), and renewal date.
   - Automated Razorpay subscription billing is marked as a Phase-2 hook in `src/lib/billing/razorpay-subscriptions.ts`.

2. **Restaurant Admin Panel (`/admin`) & Kitchen Display (`/kitchen`)**
   - Scoped strictly to the signed-in staff member's `restaurant_id` via Supabase Row Level Security (RLS).
   - Shows the restaurant's current plan, status, table/staff limits, and renewal date.
   - When a subscription is `expired` or `suspended`, features are blocked with a clear status message (evaluated centrally in `src/lib/subscription.ts`).
   - Manage tables & printable QR PDFs (`qr_tokens`), menu categories & items (with instant Sold Out), live prep timers, orders, waiter calls, guest **Need help?** requests, staff roles (`owner`, `manager`, `kitchen`), and settings (`settings`).

3. **Guest Site (`/t/[tableToken]`) — No Login**
   - Resolves the restaurant and table from the random QR token (`qr_tokens` / `tables`).
   - If the restaurant's subscription is inactive (`expired` or `suspended`), shows **"Ordering is unavailable right now"**.
   - Mobile-first (360px+): menu categories, veg/non-veg markers, spice & allergens, add-ons, item notes, cart drawer, live order status & countdown timer, **Call waiter**, **Need help?** (quick choices + custom message), **Request bill**, and **Pay at Counter** (Phase 1) / Razorpay webhook-verified payment (Phase 2).

---

## Setup Guide

### 1. Create a Supabase Project
1. Sign in at [https://supabase.com](https://supabase.com) and click **New Project**.
2. Wait for provisioning, then open **SQL Editor → New query**.

### 2. Run Schema & Seed SQL
1. Copy and run `supabase/schema.sql` in the Supabase SQL Editor.
2. Copy and run `supabase/seed.sql` in the Supabase SQL Editor.
   - Seeds **2 subscription plans** (`Starter` ₹999/mo, `Pro` ₹2,499/mo).
   - Seeds **2 demo restaurants**:
     - **Spice Garden Bistro** (`Pro` plan, `active`, 10 tables, 20 menu items).
     - **Coastal Curry House** (`Starter` plan, `trial`, 5 tables, 6 menu items).

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` (for local dev) or add these in **Vercel → Project Settings → Environment Variables**:

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase `anon` public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` secret key |
| `NEXT_PUBLIC_APP_URL` | Your app URL (e.g. `https://your-app.vercel.app`) |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated emails allowed on `/platform` |

### 4. Create Your Platform Owner & Demo Restaurant Owner Logins
1. In Supabase **Authentication → Users → Add user**, create:
   - Your platform admin user (matching `PLATFORM_ADMIN_EMAILS`) to open `/platform`.
   - Optionally, a demo owner user (e.g. `owner@spicegarden.demo`) and link it in SQL Editor:
     ```sql
     insert into public.staff (restaurant_id, user_id, role, full_name, email)
     values (
       '11111111-1111-1111-1111-111111111111',
       'PASTE_USER_UUID_HERE',
       'owner',
       'Spice Garden Owner',
       'owner@spicegarden.demo'
     );
     ```
2. Or simply log into `/platform` as the platform owner and create new restaurants with owner logins and CSV menus directly from the UI.

### 5. Run Locally or Deploy to Vercel
```bash
npm install
npm run dev
```
Or push to GitHub and import into [https://vercel.com](https://vercel.com).

---

## Demo Guest Links (After Seeding)
- **Spice Garden Bistro — Table 7:** `/t/sg_t07_9f8e7d6c5b4a3210fedcba9876543210`
- **Coastal Curry House — Table 1:** `/t/cc_t01_11223344556677889900aabbccddeeff`
