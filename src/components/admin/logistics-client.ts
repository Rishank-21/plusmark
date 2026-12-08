import { db } from "@/lib/backend/admin";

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

export async function openShipmentLabelAsAdmin(shipmentId: string): Promise<void> {
  const res = await adminFetchJson<{ kind: "url" | "html"; url?: string; html?: string }>(
    "/api/admin/logistics/label",
    {
      method: "POST",
      body: JSON.stringify({ shipmentId })
    }
  );
  if (res.kind === "url" && res.url) {
    const win = window.open(res.url, "_blank", "noopener,noreferrer");
    if (!win) throw new Error("Allow pop-ups in your browser to view the carrier label.");
    return;
  }
  if (res.kind === "html" && res.html) {
    const blob = new Blob([res.html], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
    if (!win) {
      URL.revokeObjectURL(blobUrl);
      throw new Error("Allow pop-ups in your browser to open the 4×6 shipping label.");
    }
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }
  throw new Error("No printable label returned for this shipment.");
}
