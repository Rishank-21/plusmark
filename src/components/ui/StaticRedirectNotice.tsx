"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function StaticRedirectNotice({ to, label }: { to: string; label: string }) {
  const router = useRouter();

  useEffect(() => {
    router.replace(to);
  }, [router, to]);

  return (
    <div className="pm-shell py-2xl text-center">
      <p className="text-body-sm text-muted">
        Redirecting to{" "}
        <Link href={to} className="font-medium text-ink underline underline-offset-4">
          {label}
        </Link>
        …
      </p>
    </div>
  );
}
