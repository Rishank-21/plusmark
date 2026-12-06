import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderViewClient } from "@/components/account/OrderQueryClients";

export const metadata: Metadata = {
  title: "Order details",
  robots: { index: false, follow: false }
};

export default function OrderViewPage() {
  return (
    <Suspense fallback={<div className="pm-shell py-2xl text-body-sm text-muted">Loading order details…</div>}>
      <OrderViewClient />
    </Suspense>
  );
}
