import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderInvoiceClient } from "@/components/account/OrderQueryClients";

export const metadata: Metadata = {
  title: "Tax invoice",
  robots: { index: false, follow: false }
};

export default function OrderInvoiceViewPage() {
  return (
    <Suspense fallback={<div className="pm-shell py-2xl text-body-sm text-muted">Loading tax invoice…</div>}>
      <OrderInvoiceClient />
    </Suspense>
  );
}
