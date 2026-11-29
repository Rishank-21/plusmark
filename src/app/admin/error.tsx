"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";

export default function AdminError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ErrorState
        title="Something went wrong"
        body="This screen could not be loaded right now."
        detail={error.message ? error.message : undefined}
        onRetry={reset}
      />
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-full" variant="secondary" onClick={reset}>
          Retry
        </Button>
        <ButtonLink href="/admin" variant="quiet" size="md">
          Dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
