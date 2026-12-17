import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffContext } from "@/lib/supabase/server";
import { AdminPanelClient } from "@/components/admin/AdminPanelClient";

export default async function AdminPage() {
  const staff = await getStaffContext();

  if (!staff) {
    redirect("/login?redirect=/admin");
  }

  if (staff.role === "kitchen") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-stone-900">
            Admin Access Restricted
          </h1>
          <p className="text-sm text-stone-600">
            Your account ({staff.email}) has the <strong>Kitchen</strong> role.
            Only Owners and Managers can open the Admin panel.
          </p>
          <Link
            href="/kitchen"
            className="inline-block px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
          >
            Go to Kitchen Display
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminPanelClient
      initialRestaurantId={staff.restaurantId}
      userEmail={staff.email}
    />
  );
}

