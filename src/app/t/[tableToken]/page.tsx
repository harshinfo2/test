import { GuestOrderingClient } from "@/components/guest/GuestOrderingClient";

export default async function GuestTablePage({
  params,
}: {
  params: Promise<{ tableToken: string }>;
}) {
  const { tableToken } = await params;
  return <GuestOrderingClient tableToken={tableToken} />;
}

