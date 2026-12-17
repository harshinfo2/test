import { NextRequest, NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { StaffRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  const auth = await requireStaffRole(["owner"]);
  if (auth.error) return auth.error;
  const { staff, subscription } = auth;

  const { count: currentStaffCount } = await staff.supabase
    .from("staff")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", staff.restaurantId);

  if ((currentStaffCount ?? 0) >= subscription.maxStaff) {
    return NextResponse.json(
      {
        error: `Your ${subscription.planName} plan allows up to ${subscription.maxStaff} staff accounts. Upgrade your plan to add more.`,
      },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    email?: string;
    password?: string;
    fullName?: string;
    role?: StaffRole;
  };

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const fullName = (body.fullName ?? "").trim();
  const role: StaffRole =
    body.role && ["owner", "manager", "kitchen"].includes(body.role)
      ? body.role
      : "kitchen";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters." },
      { status: 400 }
    );
  }

  const admin = getAdminSupabase();

  // Create or look up user in Supabase Auth
  let userId: string | null = null;
  const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName || email },
  });

  if (createdUser?.user) {
    userId = createdUser.user.id;
  } else if (createErr?.message?.toLowerCase().includes("already")) {
    const { data: listData } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const existing = listData?.users?.find((u) => u.email?.toLowerCase() === email);
    if (existing) {
      userId = existing.id;
    }
  }

  if (!userId) {
    return NextResponse.json(
      { error: createErr?.message || "Could not create staff user." },
      { status: 400 }
    );
  }

  const { data: inserted, error: staffErr } = await staff.supabase
    .from("staff")
    .insert({
      restaurant_id: staff.restaurantId,
      user_id: userId,
      role,
      full_name: fullName || email.split("@")[0],
      email,
    })
    .select("*")
    .single();

  if (staffErr || !inserted) {
    return NextResponse.json(
      { error: staffErr?.message || "Could not assign staff role." },
      { status: 400 }
    );
  }

  return NextResponse.json({ member: inserted }, { status: 201 });
}

