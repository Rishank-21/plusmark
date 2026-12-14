import { db, openInvoiceAsAdmin } from "@/lib/backend/admin";

export async function adminFetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Admin session expired. Please sign in again.");
  }
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {})
    }
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json;
}

export type ShipmentDocType = "label" | "invoice" | "manifest";

function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

/**
 * Downloads real courier PDFs (`label`, `invoice`, `manifest`) cleanly via server stream
 * (avoiding browser popup blockers), falling back to carrier URL, Plusmark GST Invoice
 * (for sandbox invoices), or 4x6 thermal print sheet (for sandbox labels).
 */
export async function openShipmentDocumentAsAdmin(
  shipmentId: string,
  docType: ShipmentDocType = "label"
): Promise<{ kind: "pdf" | "url" | "store_invoice" | "html"; filename?: string }> {
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Admin session expired. Please sign in again.");
  }

  const res = await fetch("/api/admin/logistics/label", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ shipmentId, docType, download: true })
  });

  const ct = (res.headers.get("content-type") ?? "").toLowerCase();
  if (res.ok && ct.includes("application/pdf")) {
    const cd = res.headers.get("content-disposition") ?? "";
    const match = cd.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || `${docType}-${shipmentId.slice(0, 8)}.pdf`;
    const blob = await res.blob();
    triggerBlobDownload(blob, filename);
    return { kind: "pdf", filename };
  }

  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    kind?: "url" | "html" | "store_invoice";
    url?: string;
    html?: string;
    filename?: string;
    orderId?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `Document download failed (${res.status})`);
  }

  if (json.kind === "url" && json.url) {
    const win = window.open(json.url, "_blank", "noopener,noreferrer");
    if (!win) throw new Error("Allow pop-ups in your browser to view the carrier PDF.");
    return { kind: "url", filename: json.filename };
  }
  if (json.kind === "store_invoice" && json.orderId) {
    await openInvoiceAsAdmin(json.orderId);
    return { kind: "store_invoice" };
  }
  if (json.kind === "html" && json.html) {
    const blob = new Blob([json.html], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
    if (!win) {
      URL.revokeObjectURL(blobUrl);
      throw new Error("Allow pop-ups in your browser to open the 4×6 shipping label.");
    }
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return { kind: "html" };
  }

  throw new Error("No downloadable document returned for this shipment.");
}

export async function openShipmentLabelAsAdmin(shipmentId: string): Promise<void> {
  await openShipmentDocumentAsAdmin(shipmentId, "label");
}
