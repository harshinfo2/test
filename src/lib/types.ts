export type StaffRole = "owner" | "manager" | "kitchen";
export type SpiceLevel = "none" | "mild" | "medium" | "hot";
export type OrderStatus =
  | "received"
  | "accepted"
  | "preparing"
  | "ready"
  | "served"
  | "cancelled";

export type StaffCallType = "waiter" | "bill";
export type StaffCallStatus = "open" | "done";
export type HelpRequestStatus = "open" | "resolved";
export type PaymentMethod = "counter" | "razorpay_upi" | "razorpay_card" | "razorpay";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type SubscriptionStatus =
  | "trial"
  | "active"
  | "overdue"
  | "expired"
  | "suspended";

export interface SubscriptionPlan {
  id: string;
  name: string;
  monthly_price_paise: number;
  max_tables: number;
  max_staff: number;
  features: string[];
  is_active: boolean;
  created_at: string;
}

export interface Subscription {
  id: string;
  restaurant_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  started_at: string;
  renew_at: string;
  provider_subscription_id: string | null;
  updated_at: string;
  subscription_plans?: SubscriptionPlan | null;
}

export interface SubscriptionAccessInfo {
  isActive: boolean;
  isBlocked: boolean;
  isOverdue: boolean;
  status: SubscriptionStatus | "none";
  planId: string | null;
  planName: string;
  monthlyPricePaise: number;
  maxTables: number;
  maxStaff: number;
  features: string[];
  startedAt: string | null;
  renewAt: string | null;
  blockReason: string | null;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  currency: string;
  tax_percent: number;
  service_charge_percent: number;
  ordering_enabled: boolean;
  timer_visible_to_guest: boolean;
  default_prep_minutes: number;
  is_suspended?: boolean;
  created_at: string;
}

export interface StaffMember {
  id: string;
  restaurant_id: string;
  user_id: string;
  role: StaffRole;
  full_name: string;
  email: string;
  created_at: string;
}

export interface DiningTable {
  id: string;
  restaurant_id: string;
  number: number;
  label: string;
  qr_token: string;
  is_active: boolean;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
  is_visible: boolean;
  default_prep_minutes: number | null;
}

export interface ItemOption {
  id: string;
  restaurant_id: string;
  item_id: string;
  name: string;
  price_paise: number;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string;
  price_paise: number;
  photo_url: string | null;
  is_veg: boolean;
  spice_level: SpiceLevel;
  allergens: string;
  prep_minutes: number | null;
  is_available: boolean;
  sort_order: number;
  item_options?: ItemOption[];
}

export interface TableSession {
  id: string;
  restaurant_id: string;
  table_id: string;
  started_at: string;
  closed_at: string | null;
}

export interface OrderItemOptionSnapshot {
  id: string;
  name: string;
  price_paise: number;
}

export interface OrderItem {
  id: string;
  restaurant_id: string;
  order_id: string;
  menu_item_id: string | null;
  name_snapshot: string;
  price_snapshot_paise: number;
  quantity: number;
  notes: string;
  options_snapshot: OrderItemOptionSnapshot[];
}

export interface Order {
  id: string;
  restaurant_id: string;
  table_session_id: string;
  table_id: string;
  order_number: string;
  status: OrderStatus;
  notes: string;
  subtotal_paise: number;
  tax_paise: number;
  service_charge_paise: number;
  total_paise: number;
  created_at: string;
  promised_at: string;
  timer_paused: boolean;
  timer_remaining_seconds: number | null;
  cancel_reason: string | null;
  client_request_id?: string | null;
  order_items?: OrderItem[];
  table?: {
    id: string;
    number: number;
    label: string;
  };
}

export interface StaffCall {
  id: string;
  restaurant_id: string;
  table_id: string;
  table_session_id: string | null;
  type: StaffCallType;
  status: StaffCallStatus;
  created_at: string;
  table?: {
    id: string;
    number: number;
    label: string;
  };
}

export interface HelpRequest {
  id: string;
  restaurant_id: string;
  table_id: string;
  table_session_id: string | null;
  category: string;
  message: string;
  status: HelpRequestStatus;
  created_at: string;
  table?: {
    id: string;
    number: number;
    label: string;
  };
}

export interface Payment {
  id: string;
  restaurant_id: string;
  table_session_id: string | null;
  order_id: string | null;
  method: PaymentMethod;
  amount_paise: number;
  status: PaymentStatus;
  provider_reference: string | null;
  created_at: string;
}

export interface GuestRestaurantDTO {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  currency: string;
  tax_percent: number;
  service_charge_percent: number;
  ordering_enabled: boolean;
  timer_visible_to_guest: boolean;
}

export interface GuestTableDTO {
  id: string;
  number: number;
  label: string;
}

export interface GuestBootstrapPayload {
  status:
    | "ok"
    | "invalid_token"
    | "table_inactive"
    | "subscription_inactive";
  restaurant?: GuestRestaurantDTO;
  table?: GuestTableDTO;
  categories?: MenuCategory[];
  items?: MenuItem[];
  session?: TableSession | null;
  orders?: Order[];
  openCalls?: StaffCall[];
  openHelpRequests?: HelpRequest[];
  payments?: Payment[];
}
