-- =============================================================================
-- Multi-Tenant SaaS Restaurant QR Ordering Platform - Supabase Postgres Schema
-- =============================================================================
-- Run this entire file in the Supabase SQL Editor (Project -> SQL Editor -> New Query).

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PLATFORM SUBSCRIPTION PLANS
-- -----------------------------------------------------------------------------

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  monthly_price_paise integer not null default 0 check (monthly_price_paise >= 0),
  max_tables integer not null default 10 check (max_tables >= 1),
  max_staff integer not null default 5 check (max_staff >= 1),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. RESTAURANTS & SUBSCRIPTIONS
-- -----------------------------------------------------------------------------

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  currency text not null default 'INR',
  tax_percent numeric(5,2) not null default 5.00 check (tax_percent >= 0 and tax_percent <= 100),
  service_charge_percent numeric(5,2) not null default 0.00 check (service_charge_percent >= 0 and service_charge_percent <= 100),
  ordering_enabled boolean not null default true,
  timer_visible_to_guest boolean not null default true,
  default_prep_minutes integer not null default 15 check (default_prep_minutes >= 1 and default_prep_minutes <= 180),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  status text not null default 'trial' check (status in ('trial', 'active', 'overdue', 'expired', 'suspended')),
  started_at timestamptz not null default now(),
  renew_at timestamptz not null default (now() + interval '14 days'),
  provider_subscription_id text, -- Phase 2 Razorpay subscription ID hook
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants(id) on delete cascade,
  currency text not null default 'INR',
  tax_percent numeric(5,2) not null default 5.00 check (tax_percent >= 0 and tax_percent <= 100),
  service_charge_percent numeric(5,2) not null default 0.00 check (service_charge_percent >= 0 and service_charge_percent <= 100),
  ordering_enabled boolean not null default true,
  timer_visible_to_guest boolean not null default true,
  default_prep_minutes integer not null default 15 check (default_prep_minutes >= 1 and default_prep_minutes <= 180),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. STAFF, TABLES & QR TOKENS
-- -----------------------------------------------------------------------------

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'kitchen')),
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table if not exists public.tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  number integer not null check (number > 0),
  label text not null,
  qr_token text not null unique check (char_length(qr_token) >= 32),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, number)
);

create table if not exists public.qr_tokens (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  token text not null unique check (char_length(token) >= 32),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_qr_tokens_table on public.qr_tokens (table_id, is_active);

-- -----------------------------------------------------------------------------
-- 4. MENU CATEGORIES, ITEMS & OPTIONS
-- -----------------------------------------------------------------------------

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  default_prep_minutes integer check (default_prep_minutes is null or (default_prep_minutes >= 1 and default_prep_minutes <= 180)),
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid not null references public.menu_categories(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_paise integer not null check (price_paise >= 0),
  photo_url text,
  is_veg boolean not null default true,
  spice_level text not null default 'mild' check (spice_level in ('none', 'mild', 'medium', 'hot')),
  allergens text not null default '',
  prep_minutes integer check (prep_minutes is null or (prep_minutes >= 1 and prep_minutes <= 180)),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.item_options (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  price_paise integer not null default 0 check (price_paise >= 0),
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. SESSIONS, ORDERS, STAFF CALLS, HELP REQUESTS & PAYMENTS
-- -----------------------------------------------------------------------------

create table if not exists public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  started_at timestamptz not null default now(),
  closed_at timestamptz
);

create unique index if not exists idx_one_open_session_per_table
  on public.table_sessions (table_id)
  where closed_at is null;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_session_id uuid not null references public.table_sessions(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  order_number text not null,
  status text not null default 'received' check (status in ('received', 'accepted', 'preparing', 'ready', 'served', 'cancelled')),
  notes text not null default '',
  subtotal_paise integer not null check (subtotal_paise >= 0),
  tax_paise integer not null check (tax_paise >= 0),
  service_charge_paise integer not null default 0 check (service_charge_paise >= 0),
  total_paise integer not null check (total_paise >= 0),
  created_at timestamptz not null default now(),
  promised_at timestamptz not null,
  timer_paused boolean not null default false,
  timer_remaining_seconds integer check (timer_remaining_seconds is null or timer_remaining_seconds >= 0),
  cancel_reason text,
  client_request_id text
);

create unique index if not exists idx_orders_idempotency
  on public.orders (table_session_id, client_request_id)
  where client_request_id is not null;

create index if not exists idx_orders_restaurant_status_created
  on public.orders (restaurant_id, status, created_at);

create index if not exists idx_orders_table_created
  on public.orders (table_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name_snapshot text not null,
  price_snapshot_paise integer not null check (price_snapshot_paise >= 0),
  quantity integer not null check (quantity > 0 and quantity <= 99),
  notes text not null default '',
  options_snapshot jsonb not null default '[]'::jsonb
);

create index if not exists idx_order_items_order_id
  on public.order_items (order_id);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  actor text not null,
  details text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_events_order_id
  on public.order_events (order_id, created_at);

create table if not exists public.staff_calls (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  table_session_id uuid references public.table_sessions(id) on delete set null,
  type text not null check (type in ('waiter', 'bill')),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_calls_restaurant_status
  on public.staff_calls (restaurant_id, status, created_at desc);

create table if not exists public.help_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete cascade,
  table_session_id uuid references public.table_sessions(id) on delete set null,
  category text not null default 'other',
  message text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_help_requests_restaurant_status
  on public.help_requests (restaurant_id, status, created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_session_id uuid references public.table_sessions(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  method text not null check (method in ('counter', 'razorpay_upi', 'razorpay_card', 'razorpay')),
  amount_paise integer not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  provider_reference text,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_session
  on public.payments (table_session_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 6. HELPER FUNCTIONS FOR RLS (SECURITY DEFINER)
-- -----------------------------------------------------------------------------

create or replace function public.is_restaurant_staff(rid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff s
    where s.restaurant_id = rid
      and s.user_id = auth.uid()
  );
$$;

create or replace function public.has_restaurant_role(rid uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff s
    where s.restaurant_id = rid
      and s.user_id = auth.uid()
      and s.role = any(allowed_roles)
  );
$$;

-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

alter table public.subscription_plans enable row level security;
alter table public.restaurants enable row level security;
alter table public.subscriptions enable row level security;
alter table public.settings enable row level security;
alter table public.staff enable row level security;
alter table public.tables enable row level security;
alter table public.qr_tokens enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.item_options enable row level security;
alter table public.table_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.staff_calls enable row level security;
alter table public.help_requests enable row level security;
alter table public.payments enable row level security;

-- subscription_plans (authenticated staff can read active plans)
drop policy if exists "authenticated_read_plans" on public.subscription_plans;
create policy "authenticated_read_plans" on public.subscription_plans
  for select to authenticated
  using (is_active = true);

-- restaurants
drop policy if exists "staff_read_own_restaurant" on public.restaurants;
create policy "staff_read_own_restaurant" on public.restaurants
  for select to authenticated
  using (public.is_restaurant_staff(id));

drop policy if exists "admin_update_own_restaurant" on public.restaurants;
create policy "admin_update_own_restaurant" on public.restaurants
  for update to authenticated
  using (public.has_restaurant_role(id, array['owner', 'manager']))
  with check (public.has_restaurant_role(id, array['owner', 'manager']));

-- subscriptions (staff can read their own restaurant's subscription)
drop policy if exists "staff_read_own_subscription" on public.subscriptions;
create policy "staff_read_own_subscription" on public.subscriptions
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

-- settings
drop policy if exists "staff_read_own_settings" on public.settings;
create policy "staff_read_own_settings" on public.settings
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_own_settings" on public.settings;
create policy "admin_manage_own_settings" on public.settings
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- staff
drop policy if exists "staff_read_own_team" on public.staff;
create policy "staff_read_own_team" on public.staff
  for select to authenticated
  using (user_id = auth.uid() or public.is_restaurant_staff(restaurant_id));

drop policy if exists "owner_manage_staff" on public.staff;
create policy "owner_manage_staff" on public.staff
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner']))
  with check (public.has_restaurant_role(restaurant_id, array['owner']));

-- tables
drop policy if exists "staff_read_tables" on public.tables;
create policy "staff_read_tables" on public.tables
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_tables" on public.tables;
create policy "admin_manage_tables" on public.tables
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- qr_tokens
drop policy if exists "staff_read_qr_tokens" on public.qr_tokens;
create policy "staff_read_qr_tokens" on public.qr_tokens
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_qr_tokens" on public.qr_tokens;
create policy "admin_manage_qr_tokens" on public.qr_tokens
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- menu_categories
drop policy if exists "staff_read_categories" on public.menu_categories;
create policy "staff_read_categories" on public.menu_categories
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_categories" on public.menu_categories;
create policy "admin_manage_categories" on public.menu_categories
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- menu_items
drop policy if exists "staff_read_items" on public.menu_items;
create policy "staff_read_items" on public.menu_items
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_items" on public.menu_items;
create policy "admin_manage_items" on public.menu_items
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- item_options
drop policy if exists "staff_read_item_options" on public.item_options;
create policy "staff_read_item_options" on public.item_options
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_manage_item_options" on public.item_options;
create policy "admin_manage_item_options" on public.item_options
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- table_sessions
drop policy if exists "staff_read_sessions" on public.table_sessions;
create policy "staff_read_sessions" on public.table_sessions
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "admin_update_sessions" on public.table_sessions;
create policy "admin_update_sessions" on public.table_sessions
  for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- orders
drop policy if exists "staff_read_orders" on public.orders;
create policy "staff_read_orders" on public.orders
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "staff_update_orders" on public.orders;
create policy "staff_update_orders" on public.orders
  for update to authenticated
  using (public.is_restaurant_staff(restaurant_id))
  with check (public.is_restaurant_staff(restaurant_id));

-- order_items
drop policy if exists "staff_read_order_items" on public.order_items;
create policy "staff_read_order_items" on public.order_items
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

-- order_events
drop policy if exists "staff_read_order_events" on public.order_events;
create policy "staff_read_order_events" on public.order_events
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "staff_insert_order_events" on public.order_events;
create policy "staff_insert_order_events" on public.order_events
  for insert to authenticated
  with check (public.is_restaurant_staff(restaurant_id));

-- staff_calls
drop policy if exists "staff_read_calls" on public.staff_calls;
create policy "staff_read_calls" on public.staff_calls
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "staff_update_calls" on public.staff_calls;
create policy "staff_update_calls" on public.staff_calls
  for update to authenticated
  using (public.is_restaurant_staff(restaurant_id))
  with check (public.is_restaurant_staff(restaurant_id));

-- help_requests
drop policy if exists "staff_read_help_requests" on public.help_requests;
create policy "staff_read_help_requests" on public.help_requests
  for select to authenticated
  using (public.is_restaurant_staff(restaurant_id));

drop policy if exists "staff_update_help_requests" on public.help_requests;
create policy "staff_update_help_requests" on public.help_requests
  for update to authenticated
  using (public.is_restaurant_staff(restaurant_id))
  with check (public.is_restaurant_staff(restaurant_id));

-- payments
drop policy if exists "admin_read_payments" on public.payments;
create policy "admin_read_payments" on public.payments
  for select to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

drop policy if exists "admin_manage_payments" on public.payments;
create policy "admin_manage_payments" on public.payments
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']));

-- -----------------------------------------------------------------------------
-- 8. REALTIME PUBLICATION
-- -----------------------------------------------------------------------------

do $$
declare
  tbl text;
  tables_to_publish text[] := array[
    'orders',
    'order_items',
    'staff_calls',
    'help_requests',
    'tables',
    'menu_items',
    'menu_categories',
    'restaurants',
    'subscriptions'
  ];
begin
  foreach tbl in array tables_to_publish loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 9. STORAGE BUCKET FOR MENU PHOTOS
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('menu-photos', 'menu-photos', true)
on conflict (id) do nothing;

drop policy if exists "public_read_menu_photos" on storage.objects;
create policy "public_read_menu_photos" on storage.objects
  for select to public
  using (bucket_id = 'menu-photos');

drop policy if exists "authenticated_upload_menu_photos" on storage.objects;
create policy "authenticated_upload_menu_photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-photos');

drop policy if exists "authenticated_delete_menu_photos" on storage.objects;
create policy "authenticated_delete_menu_photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-photos');
