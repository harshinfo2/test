import { redirect } from "next/navigation";
import { getStaffContext } from "@/lib/supabase/server";
import { KitchenDisplayClient } from "@/components/kitchen/KitchenDisplayClient";

export default async function KitchenPage() {
  const staff = await getStaffContext();

  if (!staff) {
    redirect("/login?redirect=/kitchen");
  }

  return (
    <KitchenDisplayClient
      restaurantId={staff.restaurantId}
      restaurantName={staff.restaurant.name}
      role={staff.role}
      userEmail={staff.email}
    />
  );
}

