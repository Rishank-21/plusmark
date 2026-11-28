"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { classNames } from "@/lib/format";
import { useFocusTrap } from "@/lib/useFocusTrap";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  hideScrollbars = false
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  hideScrollbars?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useFocusTrap(open, panel, onClose);

  if (!open || typeof document === "undefined") return null;

  const width = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-3xl" : "max-w-lg";

  return createPortal(
    <div className="fixed inset-0 z-[900] flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0 bg-scrim/50"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pm-modal-title"
        className={classNames(
          "relative flex w-full flex-col gap-4 rounded-t-2xl border border-line bg-surface p-5 shadow-lift animate-slide-up sm:rounded-2xl sm:animate-fade-up sm:p-6",
          width
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="pm-modal-title" className="font-display text-h3 font-bold leading-tight text-ink">
              {title}
            </h2>
            {description && <p className="text-body-sm text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="-m-1 rounded-xs p-1 text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div
          className={classNames(
            "max-h-[60vh] min-w-0 overflow-x-hidden overflow-y-auto pr-0.5",
            hideScrollbars && "modal-scrollbar-hidden"
          )}
        >
          {children}
        </div>
        {footer && <div className="flex flex-wrap justify-end gap-2 pt-1">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = "Confirm",
  destructive = false
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: string;
  confirmLabel?: string;
  destructive?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-md border border-line-strong px-4 text-body-sm font-medium text-ink transition-colors hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={classNames(
              "h-10 rounded-xs px-4 text-body-sm font-medium transition-colors",
              destructive ? "bg-danger text-onprimary hover:bg-danger/90" : "bg-primary text-onprimary hover:bg-primary-strong"
            )}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-body-sm leading-relaxed text-muted">{body}</p>
    </Modal>
  );
}
