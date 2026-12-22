import Link from "next/link";

export default async function GlobalNotFound() {
  if (process.env.NEXT_PUBLIC_APP_SURFACE === "admin") {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-start justify-center gap-4 px-6 py-16">
        <p className="text-caption font-semibold uppercase tracking-wider text-muted">404</p>
        <h1 className="font-display text-h2 font-extrabold text-ink">Admin page not found</h1>
        <p className="text-body-sm text-muted">
          That URL does not exist on the Plusmark operations desk.
        </p>
        <Link
          href="/admin"
          className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong"
        >
          Back to dashboard
        </Link>
      </main>
    );
  }

  const [{ NotFoundRecovery }, { StorefrontShell }] = await Promise.all([
    import("@/components/layout/NotFoundRecovery"),
    import("@/components/layout/StorefrontShell")
  ]);

  return (
    <StorefrontShell>
      <NotFoundRecovery />
    </StorefrontShell>
  );
}
