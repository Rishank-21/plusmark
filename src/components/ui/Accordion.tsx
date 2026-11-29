"use client";

import { useId, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { classNames } from "@/lib/format";

export interface AccordionEntry {
  id: string;
  question: string;
  answer: React.ReactNode;
  meta?: React.ReactNode;
}

export function Accordion({
  items,
  defaultOpenId,
  allowMultiple = false,
  openIds: controlledOpenIds,
  onToggleId,
  indicator = "plus-minus",
  headingTag = "h3",
  className
}: {
  items: AccordionEntry[];
  /** Pass explicit `null` to keep all rows collapsed initially. */
  defaultOpenId?: string | null;
  allowMultiple?: boolean;
  openIds?: string[];
  onToggleId?: (id: string) => void;
  indicator?: "plus-minus" | "chevron";
  headingTag?: "h2" | "h3";
  className?: string;
}) {
  const initialId = defaultOpenId !== undefined ? defaultOpenId : items[0]?.id ?? null;
  const [internalOpenIds, setInternalOpenIds] = useState<string[]>(() => (initialId ? [initialId] : []));
  const baseId = useId();
  const activeIds = controlledOpenIds ?? internalOpenIds;

  const toggle = (id: string) => {
    if (onToggleId) {
      onToggleId(id);
      return;
    }
    setInternalOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (allowMultiple) {
        return isOpen ? prev.filter((item) => item !== id) : [...prev, id];
      }
      return isOpen ? [] : [id];
    });
  };

  const Heading = headingTag;

  return (
    <div className={classNames("divide-y divide-line border-y border-line", className)}>
      {items.map((item) => {
        const open = activeIds.includes(item.id);
        const panelId = `${baseId}-${item.id}-panel`;
        const buttonId = `${baseId}-${item.id}-button`;
        return (
          <div key={item.id} id={`accordion-${item.id}`}>
            <Heading>
              <button
                id={buttonId}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className="group flex w-full items-center justify-between gap-4 py-4 text-left sm:py-5"
              >
                <span className="font-display text-[0.9375rem] font-semibold leading-snug text-ink sm:text-[1.0625rem]">
                  {item.question}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {item.meta && (
                    <span className="inline-flex items-center gap-1.5 text-caption text-muted">{item.meta}</span>
                  )}
                  <span className="text-muted transition-colors group-hover:text-ink" aria-hidden>
                    {indicator === "chevron" ? (
                      <ChevronDown className={classNames("size-4 transition-transform duration-200", open && "rotate-180")} />
                    ) : open ? (
                      <Minus className="size-4" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                  </span>
                </span>
              </button>
            </Heading>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!open}
              className="pb-5 text-body-sm leading-relaxed text-muted"
            >
              {item.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Collapsible({
  title,
  defaultOpen = false,
  children
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="border-b border-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 py-3 text-left text-body-sm font-medium text-ink"
      >
        {title}
        <ChevronDown className={classNames("size-4 text-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="pb-4">
        {children}
      </div>
    </div>
  );
}
