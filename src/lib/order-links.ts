/**
 * Builds canonical customer order detail and invoice links compatible with
 * both static CDN export hosting and SSR deployments.
 */
export function orderDetailHref(orderId: string): string {
  return `/account/orders/view?id=${encodeURIComponent(orderId)}`;
}

export function orderInvoiceHref(orderId: string): string {
  return `/account/orders/invoice?id=${encodeURIComponent(orderId)}`;
}
