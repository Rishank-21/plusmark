import { Check, Circle, Clock } from "lucide-react";
import { classNames, formatDateTime } from "@/lib/format";
import { ORDER_STATUS_LABEL } from "@/components/admin/adminData";
import type { OrderStatus, Shipment } from "@/types";

/**
 * Fulfilment timeline. Events only exist where demo-data.ts created a shipment,
 * so an order that never moved shows the honest "no dispatch events yet" line
 * rather than a fabricated history.
 */
export function StatusTimeline({
  events,
  currentStatus
}: {
  events: Shipment["events"];
  currentStatus: OrderStatus;
}) {
  if (!events.length) {
    return (
      <p className="flex items-start gap-2 rounded-2xl bg-subtle/55 p-3 text-caption leading-relaxed text-graphite">
        <Circle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        No dispatch events recorded yet.
      </p>
    );
  }

  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const lastIndex = sorted.length - 1;

  return (
    <ol className="flex flex-col">
      {sorted.map((event, index) => {
        const done = index < lastIndex;
        const isCurrent = index === lastIndex;
        return (
          <li key={`${event.at}-${event.status}`} className="relative flex gap-3 pb-4 last:pb-0">
            {index !== lastIndex && (
              <span className="absolute left-[0.6875rem] top-5 h-full w-px bg-subtle" aria-hidden />
            )}
            <span
              className={classNames(
                "relative z-10 mt-0.5 flex size-[1.375rem] shrink-0 items-center justify-center rounded-full",
                done ? "bg-navy-wash text-navy-deep" : isCurrent ? "bg-blue text-onprimary" : "bg-subtle text-graphite"
              )}
            >
              {done ? (
                <Check className="size-3" aria-hidden />
              ) : isCurrent ? (
                <Clock className="size-3" aria-hidden />
              ) : (
                <Circle className="size-2" aria-hidden />
              )}
              <span className="sr-only">{done ? "Completed:" : isCurrent ? "Current stage:" : "Recorded:"}</span>
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body-sm font-medium text-ink">
                {ORDER_STATUS_LABEL[event.status] ?? event.status.replace(/_/g, " ")}
              </p>
              <p className="text-caption text-graphite">{event.note}</p>
              <p className="tabular text-[0.6875rem] text-graphite-light">
                {formatDateTime(event.at)}
                {event.location ? ` · ${event.location}` : ""}
              </p>
            </div>
          </li>
        );
      })}
      <li className="mt-2 pt-2 text-[0.6875rem] leading-snug text-graphite-light">
        Status: <span className="font-medium text-graphite">{ORDER_STATUS_LABEL[currentStatus]}</span>
      </li>
    </ol>
  );
}
