-- =============================================================================
-- Multi-Tenant SaaS Seed Data: 2 Subscription Plans & 2 Demo Restaurants
-- =============================================================================
-- Safe to re-run (uses fixed UUIDs + ON CONFLICT DO NOTHING).

-- 1. Two Subscription Plans
insert into public.subscription_plans (
  id, name, monthly_price_paise, max_tables, max_staff, features, is_active
) values
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    'Starter',
    99900,
    10,
    5,
    '["QR Table Ordering", "Kitchen Display", "Waiter & Help Requests"]'::jsonb,
    true
  ),
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    'Pro',
    249900,
    40,
    25,
    '["Everything in Starter", "Custom Prep Timers", "Multi-Manager Roles", "Priority Support"]'::jsonb,
    true
  )
on conflict (id) do nothing;

-- 2. Demo Restaurant #1: Spice Garden Bistro (Pro Plan, Active)
insert into public.restaurants (
  id, name, slug, logo_url, currency, tax_percent, service_charge_percent,
  ordering_enabled, timer_visible_to_guest, default_prep_minutes, is_suspended
) values (
  '11111111-1111-1111-1111-111111111111',
  'Spice Garden Bistro',
  'spice-garden-bistro',
  null,
  'INR',
  5.00,
  0.00,
  true,
  true,
  15,
  false
) on conflict (id) do nothing;

insert into public.settings (
  restaurant_id, currency, tax_percent, service_charge_percent,
  ordering_enabled, timer_visible_to_guest, default_prep_minutes
) values (
  '11111111-1111-1111-1111-111111111111',
  'INR', 5.00, 0.00, true, true, 15
) on conflict (restaurant_id) do nothing;

insert into public.subscriptions (
  restaurant_id, plan_id, status, started_at, renew_at
) values (
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
  'active',
  now() - interval '10 days',
  now() + interval '20 days'
) on conflict (restaurant_id) do nothing;

-- 10 Tables for Spice Garden Bistro
insert into public.tables (id, restaurant_id, number, label, qr_token, is_active) values
  ('20000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 1,  'Table 1',  'sg_t01_a1b2c3d4e5f60718293a4b5c6d7e8f90', true),
  ('20000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 2,  'Table 2',  'sg_t02_b2c3d4e5f60718293a4b5c6d7e8f90a1', true),
  ('20000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 3,  'Table 3',  'sg_t03_c3d4e5f60718293a4b5c6d7e8f90a1b2', true),
  ('20000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 4,  'Table 4',  'sg_t04_d4e5f60718293a4b5c6d7e8f90a1b2c3', true),
  ('20000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 5,  'Table 5',  'sg_t05_e5f60718293a4b5c6d7e8f90a1b2c3d4', true),
  ('20000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 6,  'Table 6',  'sg_t06_f60718293a4b5c6d7e8f90a1b2c3d4e5', true),
  ('20000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', 7,  'Table 7',  'sg_t07_9f8e7d6c5b4a3210fedcba9876543210', true),
  ('20000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', 8,  'Table 8',  'sg_t08_1234567890abcdef1234567890abcdef', true),
  ('20000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 9,  'Table 9',  'sg_t09_abcdef1234567890abcdef1234567890', true),
  ('20000000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111', 10, 'Table 10', 'sg_t10_0f1e2d3c4b5a69788796a5b4c3d2e1f0', true)
on conflict (id) do nothing;

insert into public.qr_tokens (restaurant_id, table_id, token, is_active)
select restaurant_id, id, qr_token, is_active
from public.tables
where restaurant_id = '11111111-1111-1111-1111-111111111111'
on conflict (token) do nothing;

-- Categories & 20 Items for Spice Garden Bistro
insert into public.menu_categories (id, restaurant_id, name, sort_order, is_visible, default_prep_minutes) values
  ('30000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Starters',          1, true, 12),
  ('30000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Main Course',       2, true, 18),
  ('30000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Breads & Rice',     3, true, 10),
  ('30000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Drinks & Desserts', 4, true, 6)
on conflict (id) do nothing;

insert into public.menu_items (
  id, restaurant_id, category_id, name, description, price_paise, photo_url,
  is_veg, spice_level, allergens, prep_minutes, is_available, sort_order
) values
  ('40000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000001',
   'Paneer Tikka', 'Char-grilled cottage cheese cubes marinated in yogurt and spices with bell peppers.', 26900, '/menu-placeholder.svg', true, 'medium', 'Dairy', 12, true, 1),
  ('40000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000001',
   'Crispy Corn Pepper', 'Golden fried sweet corn tossed with crushed black pepper, spring onions and lime.', 21900, '/menu-placeholder.svg', true, 'mild', '', 10, true, 2),
  ('40000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000001',
   'Hara Bhara Kabab', 'Pan-seared spinach, green pea and potato patties stuffed with spiced cashews.', 22900, '/menu-placeholder.svg', true, 'mild', 'Tree Nuts', 12, true, 3),
  ('40000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000001',
   'Chicken 65', 'Crisp South Indian spiced boneless chicken bites with curry leaves and green chillies.', 29900, '/menu-placeholder.svg', false, 'hot', '', 14, true, 4),
  ('40000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000001',
   'Tandoori Chicken Half', 'Smoky bone-in chicken marinated overnight in hung curd and Kashmiri chilli.', 34900, '/menu-placeholder.svg', false, 'medium', 'Dairy', 16, true, 5),
  ('40000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Paneer Butter Masala', 'Soft paneer simmered in rich tomato-cashew makhani gravy finished with cream.', 31900, '/menu-placeholder.svg', true, 'mild', 'Dairy, Tree Nuts', 16, true, 1),
  ('40000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Dal Tadka', 'Yellow lentils slow-cooked and tempered with ghee, cumin, garlic and red chillies.', 22900, '/menu-placeholder.svg', true, 'mild', 'Dairy', 14, true, 2),
  ('40000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Kadai Vegetable', 'Seasonal vegetables tossed with roasted coriander seeds, onions and capsicum.', 26900, '/menu-placeholder.svg', true, 'medium', '', 15, true, 3),
  ('40000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Butter Chicken', 'Tandoori pulled chicken folded into velvety spiced tomato butter gravy.', 36900, '/menu-placeholder.svg', false, 'mild', 'Dairy, Tree Nuts', 18, true, 4),
  ('40000000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Mutton Rogan Josh', 'Tender slow-braised lamb in aromatic Kashmiri saffron and fennel gravy.', 44900, '/menu-placeholder.svg', false, 'hot', 'Dairy', 22, true, 5),
  ('40000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000002',
   'Palak Paneer', 'Fresh spinach puree tempered with garlic and studded with cottage cheese.', 29900, '/menu-placeholder.svg', true, 'mild', 'Dairy', 15, true, 6),
  ('40000000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000003',
   'Butter Naan', 'Pillowy clay-oven leavened flatbread brushed with melted butter.', 6900, '/menu-placeholder.svg', true, 'none', 'Gluten, Dairy', 8, true, 1),
  ('40000000-0000-0000-0000-000000000013', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000003',
   'Garlic Naan', 'Tandoor-baked naan topped with roasted garlic and fresh coriander.', 8500, '/menu-placeholder.svg', true, 'none', 'Gluten, Dairy', 8, true, 2),
  ('40000000-0000-0000-0000-000000000014', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000003',
   'Tandoori Roti', 'Whole wheat crisp roti baked in the charcoal tandoor.', 4500, '/menu-placeholder.svg', true, 'none', 'Gluten', 7, true, 3),
  ('40000000-0000-0000-0000-000000000015', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000003',
   'Jeera Rice', 'Fragrant aged basmati rice tempered with toasted cumin and ghee.', 17900, '/menu-placeholder.svg', true, 'none', 'Dairy', 10, true, 4),
  ('40000000-0000-0000-0000-000000000016', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000003',
   'Hyderabadi Chicken Dum Biryani', 'Layered saffron basmati rice and spiced chicken slow-cooked on dum with raita.', 34900, '/menu-placeholder.svg', false, 'medium', 'Dairy', 18, true, 5),
  ('40000000-0000-0000-0000-000000000017', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000004',
   'Fresh Lime Soda', 'Sparkling chilled lime cooler. Choose sweet, salted or mixed.', 9900, '/menu-placeholder.svg', true, 'none', '', 5, true, 1),
  ('40000000-0000-0000-0000-000000000018', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000004',
   'Mango Lassi', 'Thick churned yogurt smoothie blended with Alphonso mango pulp.', 14900, '/menu-placeholder.svg', true, 'none', 'Dairy', 5, true, 2),
  ('40000000-0000-0000-0000-000000000019', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000004',
   'Masala Chai', 'Slow-brewed Assam tea infused with crushed cardamom and fresh ginger.', 6900, '/menu-placeholder.svg', true, 'none', 'Dairy', 6, true, 3),
  ('40000000-0000-0000-0000-000000000020', '11111111-1111-1111-1111-111111111111', '30000000-0000-0000-0000-000000000004',
   'Warm Gulab Jamun (2 pcs)', 'Golden milk dumplings soaked in rose-cardamom syrup.', 12900, '/menu-placeholder.svg', true, 'none', 'Dairy, Gluten', 6, true, 4)
on conflict (id) do nothing;

insert into public.item_options (id, restaurant_id, item_id, name, price_paise) values
  ('50000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000001', 'Extra Mint Chutney', 2000),
  ('50000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000006', 'Extra Butter Topping', 2500),
  ('50000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000006', 'Jain Style (No Onion/Garlic)', 0),
  ('50000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000009', 'Extra Gravy Portion', 5000),
  ('50000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000016', 'Extra Boondi Raita', 3500),
  ('50000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000016', 'Boiled Egg Add-on', 3000),
  ('50000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', '40000000-0000-0000-0000-000000000020', 'Vanilla Ice Cream Scoop', 4500)
on conflict (id) do nothing;

-- =============================================================================
-- 3. Demo Restaurant #2: Coastal Curry House (Starter Plan, Trial)
-- =============================================================================
insert into public.restaurants (
  id, name, slug, logo_url, currency, tax_percent, service_charge_percent,
  ordering_enabled, timer_visible_to_guest, default_prep_minutes, is_suspended
) values (
  '22222222-2222-2222-2222-222222222222',
  'Coastal Curry House',
  'coastal-curry-house',
  null,
  'INR',
  5.00,
  0.00,
  true,
  true,
  12,
  false
) on conflict (id) do nothing;

insert into public.settings (
  restaurant_id, currency, tax_percent, service_charge_percent,
  ordering_enabled, timer_visible_to_guest, default_prep_minutes
) values (
  '22222222-2222-2222-2222-222222222222',
  'INR', 5.00, 0.00, true, true, 12
) on conflict (restaurant_id) do nothing;

insert into public.subscriptions (
  restaurant_id, plan_id, status, started_at, renew_at
) values (
  '22222222-2222-2222-2222-222222222222',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'trial',
  now() - interval '3 days',
  now() + interval '11 days'
) on conflict (restaurant_id) do nothing;

insert into public.tables (id, restaurant_id, number, label, qr_token, is_active) values
  ('21000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 1, 'Table 1', 'cc_t01_11223344556677889900aabbccddeeff', true),
  ('21000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 2, 'Table 2', 'cc_t02_223344556677889900aabbccddeeff11', true),
  ('21000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 3, 'Table 3', 'cc_t03_3344556677889900aabbccddeeff1122', true),
  ('21000000-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 4, 'Table 4', 'cc_t04_44556677889900aabbccddeeff112233', true),
  ('21000000-0000-0000-0000-000000000005', '22222222-2222-2222-2222-222222222222', 5, 'Table 5', 'cc_t05_556677889900aabbccddeeff11223344', true)
on conflict (id) do nothing;

insert into public.qr_tokens (restaurant_id, table_id, token, is_active)
select restaurant_id, id, qr_token, is_active
from public.tables
where restaurant_id = '22222222-2222-2222-2222-222222222222'
on conflict (token) do nothing;

insert into public.menu_categories (id, restaurant_id, name, sort_order, is_visible, default_prep_minutes) values
  ('31000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Coastal Starters', 1, true, 12),
  ('31000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Curries & Appam',  2, true, 16)
on conflict (id) do nothing;

insert into public.menu_items (
  id, restaurant_id, category_id, name, description, price_paise, photo_url,
  is_veg, spice_level, allergens, prep_minutes, is_available, sort_order
) values
  ('41000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000001',
   'Prawn Pepper Fry', 'Fresh tiger prawns pan-tossed with crushed Tellicherry pepper and curry leaves.', 38900, '/menu-placeholder.svg', false, 'hot', 'Shellfish', 12, true, 1),
  ('41000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000001',
   'Banana Flower Cutlet', 'Crisp spiced vazhaipoo patties served with coconut-mint dip.', 19900, '/menu-placeholder.svg', true, 'mild', '', 10, true, 2),
  ('41000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000002',
   'Malabar Fish Curry', 'Seer fish simmered in tangy coconut milk and kokum gravy.', 39900, '/menu-placeholder.svg', false, 'medium', 'Fish', 16, true, 1),
  ('41000000-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000002',
   'Vegetable Stew & Appam', 'Velvety coconut vegetable stew paired with 2 lacy fermented rice appams.', 27900, '/menu-placeholder.svg', true, 'none', '', 14, true, 2),
  ('41000000-0000-0000-0000-000000000005', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000002',
   'Ghee Roast Chicken', 'Slow-roasted Mangalorean chicken in fiery red chilli and roasted spice masala.', 34900, '/menu-placeholder.svg', false, 'hot', 'Dairy', 16, true, 3),
  ('41000000-0000-0000-0000-000000000006', '22222222-2222-2222-2222-222222222222', '31000000-0000-0000-0000-000000000002',
   'Sol Kadhi', 'Chilled kokum and coconut milk digestive cooler.', 8900, '/menu-placeholder.svg', true, 'none', '', 4, true, 4)
on conflict (id) do nothing;
