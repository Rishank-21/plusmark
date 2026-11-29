import { GridSkeleton, Skeleton } from "@/components/ui/States";

export default function StorefrontLoading() {
  return (
    <div className="pm-shell py-8 lg:py-12" role="status" aria-live="polite">
      <span className="sr-only">Loading page</span>
      <Skeleton className="h-4 w-44" />
      <Skeleton className="mt-4 h-9 w-80 max-w-full" />
      <Skeleton className="mt-3 h-4 w-[32rem] max-w-full" />
      <div className="mt-10">
        <GridSkeleton count={8} />
      </div>
    </div>
  );
}
