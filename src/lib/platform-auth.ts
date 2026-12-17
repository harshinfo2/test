import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  isPlatformAdminEmail,
} from "@/lib/supabase/server";

export async function requirePlatformAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: NextResponse.json({ error: "Please log in first." }, { status: 401 }),
    };
  }
  if (!isPlatformAdminEmail(user.email)) {
    return {
      error: NextResponse.json(
        {
          error:
            "Access denied. Add your email to PLATFORM_ADMIN_EMAILS in environment variables.",
        },
        { status: 403 }
      ),
    };
  }
  return { user };
}

