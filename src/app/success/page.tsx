import type { Metadata } from "next";
import { SuccessView } from "@/app/success/success-view";

export const metadata: Metadata = { title: "Order received" };

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="page">
      <div className="wrap">
        <SuccessView sessionId={params.session_id ?? ""} />
      </div>
    </main>
  );
}
