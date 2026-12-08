"use client";

import { useSearchParams } from "next/navigation";
import { AccountApp } from "@/components/account/AccountApp";
import { InvoiceView } from "@/components/account/InvoiceView";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";

export function OrderViewClient() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id")?.trim() ?? "";

  if (!id) {
    return (
      <div className="pm-shell py-2xl">
        <Notice tone="info" title="No order selected">
          Open an order from your account history, or look one up with your reference and checkout email.
        </Notice>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/account/orders">Order history</ButtonLink>
          <ButtonLink href="/track-order" variant="secondary">
            Track an order
          </ButtonLink>
        </div>
      </div>
    );
  }

  return <AccountApp section="order" orderId={id} />;
}

export function OrderInvoiceClient() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id")?.trim() ?? "";
  const reference = searchParams.get("ref")?.trim() ?? "";
  const token = searchParams.get("token")?.trim() ?? "";

  if (!id && !reference) {
    return (
      <div className="pm-shell py-2xl">
        <Notice tone="info" title="No order selected">
          Select an order from your account history to view its bill.
        </Notice>
        <div className="mt-4">
          <ButtonLink href="/account/orders" className="rounded-full">Order history</ButtonLink>
        </div>
      </div>
    );
  }

  return <InvoiceView orderId={id} orderReference={reference} guestToken={token} />;
}
