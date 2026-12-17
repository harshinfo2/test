import Link from "next/link";
import { redirect } from "next/navigation";
import {
  createServerSupabaseClient,
  isPlatformAdminEmail,
} from "@/lib/supabase/server";
import { PlatformClient } from "@/components/platform/PlatformClient";

export default async function PlatformPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/platform");
  }

  if (!isPlatformAdminEmail(user.email)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-stone-900">
            Platform Seller Access Required
          </h1>
          <p className="text-sm text-stone-600">
            You are signed in as <strong>{user.email}</strong>, which is not listed
            in <code className="bg-stone-100 px-1.5 py-0.5 rounded">PLATFORM_ADMIN_EMAILS</code>.
          </p>
          <p className="text-xs text-stone-500">
            Add your email to <code className="bg-stone-100 px-1 rounded">PLATFORM_ADMIN_EMAILS</code> in{" "}
            <code className="bg-stone-100 px-1 rounded">.env.local</code> or Vercel Environment Variables, then reload.
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return <PlatformClient userEmail={user.email ?? ""} />;
}

