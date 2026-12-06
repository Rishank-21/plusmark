import { NotFoundRecovery } from "@/components/layout/NotFoundRecovery";
import { StorefrontShell } from "@/components/layout/StorefrontShell";

export default function GlobalNotFound() {
  return (
    <StorefrontShell>
      <NotFoundRecovery />
    </StorefrontShell>
  );
}
