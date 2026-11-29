"use client";

import Link from "next/link";
import { Heart, MapPin, MessageCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { brand } from "@/lib/catalog";
import { classNames, formatInr } from "@/lib/format";
import { useToast } from "@/state/toast";
import { useWishlist } from "@/state/wishlist";
import type { Product, Variant } from "@/types";

/**
 * Borderless Nike-style buy actions for the PDP right column.
 * Price and delivery details live once above and inside the expandable
 * Delivery accordion respectively, avoiding duplicated buy-box cards.
 */
export function PurchasePanel({
  product,
  variant,
  quantity,
  onQuantityChange,
  onAdd,
  onBuyNow
}: {
  product: Product;
  variant: Variant | null;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  onAdd: () => void;
  onBuyNow: () => void;
}) {
  const toast = useToast();
  const wishlist = useWishlist();
  const saved = wishlist.hydrated && wishlist.has(product.slug);

  const priced = product.enquiryOnly ? null : variant?.priceInr ?? firstListedPrice(product);
  const total = priced === null ? null : priced * quantity;
  const enquiryMessage = `Hi Plusmark, I would like a quotation for ${product.name}${
    variant ? ` (${variant.size.label})` : ""
  }, quantity ${quantity}.`;
  const whatsappHref = `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(enquiryMessage)}`;
  const contactHref = `/contact?product=${encodeURIComponent(product.slug)}${
    variant ? `&size=${encodeURIComponent(variant.size.label)}` : ""
  }&quantity=${quantity}`;

  return (
    <div id="buy-box" className="flex min-w-0 flex-col gap-3.5" aria-label="Buy this board">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-sm font-medium text-ink">Quantity</span>
        <div className="flex items-center gap-3">
          {total !== null && quantity > 1 && (
            <span className="tabular text-caption text-muted">
              {formatInr(total)} + GST
            </span>
          )}
          <QuantityStepper
            value={quantity}
            onChange={onQuantityChange}
            min={product.minimumOrderQuantity}
            max={999}
            size="sm"
            label="Quantity"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {product.enquiryOnly ? (
          <>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-primary text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong"
            >
              <MessageCircle className="size-4" aria-hidden />
              Ask on WhatsApp
            </a>
            <Link
              href={contactHref}
              className="flex h-[3.25rem] w-full items-center justify-center rounded-full border border-line-strong bg-surface text-body-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-subtle/60"
            >
              Send an enquiry
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onBuyNow}
              className="h-[3.25rem] w-full rounded-full bg-primary text-body-sm font-semibold text-onprimary transition-colors hover:bg-primary-strong"
            >
              Buy Now
            </button>
            <button
              type="button"
              onClick={onAdd}
              className="h-[3.25rem] w-full rounded-full border border-line-strong bg-surface text-body-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-subtle/60"
            >
              Add to cart
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => {
            const result = wishlist.toggle(product.slug);
            toast.push(result.message, result.saved ? "success" : "info");
          }}
          aria-pressed={saved}
          className={classNames(
            "-ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-page",
            saved ? "text-primary" : "text-muted hover:text-ink"
          )}
        >
          <Heart className={classNames("size-4", saved && "fill-current")} aria-hidden />
          {saved ? "Saved to wishlist" : "Favourite"}
        </button>
        <Link
          href={contactHref}
          className="inline-flex min-h-10 items-center text-caption font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink lg:min-h-0"
        >
          {product.enquiryOnly ? "Custom quote" : "Bulk or custom quote"}
        </Link>
      </div>
    </div>
  );
}

export function PincodeModal({
  open,
  onClose,
  pincodeDraft,
  onDraftChange,
  pincodeError,
  onSubmit
}: {
  open: boolean;
  onClose: () => void;
  pincodeDraft: string;
  onDraftChange: (next: string) => void;
  pincodeError: string;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Check delivery" description="Set your delivery PIN code for checkout." size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label htmlFor="pdp-pincode" className="text-body-sm font-medium text-ink">
          Delivery PIN code
        </label>
        <input
          id="pdp-pincode"
          value={pincodeDraft}
          onChange={(event) => onDraftChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="e.g. 380009"
          aria-invalid={Boolean(pincodeError)}
          aria-describedby={pincodeError ? "pdp-pincode-error" : undefined}
          className="h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-body-sm text-ink focus:border-primary focus:outline-none"
        />
        {pincodeError && (
          <p id="pdp-pincode-error" role="alert" className="text-caption font-medium text-danger">
            {pincodeError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-full border border-line-strong px-4 text-caption font-medium text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button type="submit" className="h-10 rounded-full bg-primary px-5 text-caption font-semibold text-onprimary hover:bg-primary-strong">
            Save PIN code
          </button>
        </div>
        <p className="text-caption leading-relaxed text-muted">
          State-wise shipping charges are calculated at checkout once your delivery state is confirmed.
        </p>
      </form>
    </Modal>
  );
}

export function DeliveryLocationLine({ pincode, onOpen }: { pincode: string; onOpen: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink">
      <MapPin className="size-3.5 shrink-0 text-muted" aria-hidden />
      <span>
        Delivering to <strong className="font-semibold">{pincode || "your PIN code"}</strong>
      </span>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
      >
        {pincode ? "Change" : "Set PIN"}
      </button>
    </div>
  );
}

function firstListedPrice(product: Product): number | null {
  const prices = product.variants
    .filter((item) => (item.packQty ?? 1) === 1)
    .map((item) => item.priceInr)
    .filter((value): value is number => value !== null);
  return prices.length ? Math.min(...prices) : null;
}

export function Amount({ value, size = "md" }: { value: number; size?: "md" | "lg" }) {
  const [whole, paise] = value.toFixed(2).split(".");
  const formatted = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(whole));
  return (
    <span className={classNames("tabular inline-flex items-baseline font-display font-bold leading-none text-ink", size === "lg" ? "text-[1.625rem] sm:text-[1.75rem]" : "text-body")}>
      <span className={classNames(size === "lg" ? "text-[0.9375rem] font-semibold sm:text-body-sm" : "text-caption")}>₹</span>
      <span>{formatted}</span>
      {paise !== "00" && <sup className="text-[0.6em] font-semibold text-muted">.{paise}</sup>}
    </span>
  );
}
