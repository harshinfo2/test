import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const hasPlatformAdmins = Boolean(process.env.PLATFORM_ADMIN_EMAILS);

  if (!hasUrl || !hasAnonKey || !hasServiceKey) {
    return NextResponse.json(
      {
        ok: false,
        env: { hasUrl, hasAnonKey, hasServiceKey, hasPlatformAdmins },
        error: "Missing required Supabase environment variables.",
      },
      { status: 500 }
    );
  }

  try {
    const admin = getAdminSupabase();
    const { error } = await admin.from("restaurants").select("id").limit(1);
    if (error) {
      return NextResponse.json(
        {
          ok: false,
          env: { hasUrl, hasAnonKey, hasServiceKey, hasPlatformAdmins },
          error: error.message,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      env: { hasUrl, hasAnonKey, hasServiceKey, hasPlatformAdmins },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        env: { hasUrl, hasAnonKey, hasServiceKey, hasPlatformAdmins },
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
