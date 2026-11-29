"use client";

import { AdminAiCopilot } from "@/components/admin/AdminAiCopilot";
import { AdminPageHeader } from "@/components/admin/Metrics";

export default function AdminAgentPage() {
  return (
    <>
      <AdminPageHeader
        title="AI Copilot"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "AI Copilot" }]}
      />
      <AdminAiCopilot variant="page" />
    </>
  );
}
