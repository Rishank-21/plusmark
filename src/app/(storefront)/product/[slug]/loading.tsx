import { Skeleton } from "@/components/ui/States";

export default function ProductLoading() {
  return (
    <div className="pm-shell py-5 lg:py-8" role="status" aria-live="polite">
      <span className="sr-only">Loading product details</span>
      <Skeleton className="h-4 w-64 max-w-full" />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.28fr)_minmax(21rem,28rem)] lg:gap-12 xl:gap-16">
        <div className="flex flex-col gap-3 lg:flex-row lg:gap-4">
          <div className="order-2 flex gap-2 lg:order-1 lg:w-[4.25rem] lg:flex-col">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-square w-16 rounded-md lg:w-[4.25rem]" />
            ))}
          </div>
          <Skeleton className="order-1 aspect-[4/3] w-full flex-1 rounded-xl lg:order-2" />
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-8 w-5/6" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[3rem] rounded-full" />
            ))}
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <Skeleton className="h-[3.25rem] w-full rounded-full" />
            <Skeleton className="h-[3.25rem] w-full rounded-full" />
          </div>
          <Skeleton className="h-14 w-full rounded-xs" />
        </div>
      </div>
      <div className="mt-10 flex gap-8 border-y border-line py-4">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-5 w-24" />
      </div>
    </div>
  );
}
