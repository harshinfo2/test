import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getStaffContext,
  isPlatformAdminEmail,
} from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const staff = await getStaffContext();
  return NextResponse.json({
    authenticated: true,
    userId: user.id,
    email: user.email,
    isPlatformAdmin: isPlatformAdminEmail(user.email),
    staff: staff
      ? {
          restaurantId: staff.restaurantId,
          role: staff.role,
          fullName: staff.fullName,
          restaurant: staff.restaurant,
        }
      : null,
  });
}

