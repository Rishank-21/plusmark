"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { getProduct, getSeries, parseFrameTag } from "@/lib/catalog";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { productPath } from "@/lib/product-urls";
import { swatchHexForColour } from "@/lib/product-colours";

export interface OrderItemLineData {
  id?: string;
  order_id?: string;
  product_id?: string | null;
  name: string;
  slug?: string | null;
  sku?: string | null;
  hsn_code?: string | null;
  variant_label?: string | null;
  options?: Record<string, unknown> | null;
  image?: string | null;
  quantity: number;
}

export interface OrderProductMetaData {
  id: string;
  slug: string;
  frame?: string | null;
  surface?: string | null;
  corners?: string | null;
  board_type?: string | null;
  magnetic?: boolean;
  double_sided?: boolean;
  series_id?: string | null;
  series_name?: string | null;
  tags?: string[] | null;
}

const FRAME_DISPLAY_MAP: Record<string, string> = {
  "metallic-premium": "Metallic Premium",
  "eco-premium": "Eco Premium",
  "deluxe-standard": "Deluxe Standard",
  "eco-regular": "Eco Regular"
};

export interface ResolvedOrderItemSpecs {
  size: string | null;
  colour: string | null;
  colourHex: string | null;
  frameGrade: string | null;
  frameDetail: string | null;
  surfaceType: string | null;
  surfaceDetail: string | null;
  doubleSided: boolean;
  extraOptions: { key: string; value: string }[];
  thumbSrc: string | null;
  editHref: string | null;
  viewHref: string | null;
}

function cleanStr(v: unknown): string | null {
  if (typeof v !== "string") return v === null || v === undefined ? null : String(v).trim() || null;
  const t = v.trim();
  return t || null;
}

export function resolveOrderItemSpecs(
  item: OrderItemLineData,
  dbMeta?: OrderProductMetaData | null
): ResolvedOrderItemSpecs {
  const localProd = item.slug ? getProduct(item.slug) : undefined;
  const opts = (item.options && typeof item.options === "object" && !Array.isArray(item.options)
    ? item.options
    : {}) as Record<string, unknown>;

  let size: string | null = null;
  let colour: string | null = null;
  const extraOptions: { key: string; value: string }[] = [];

  for (const [rawKey, rawVal] of Object.entries(opts)) {
    const val = cleanStr(rawVal);
    if (!val) continue;
    const keyLower = rawKey.trim().toLowerCase();
    if (keyLower === "size") size = val;
    else if (keyLower === "colour" || keyLower === "color") colour = val;
    else extraOptions.push({ key: rawKey.trim(), value: val });
  }

  // Fallback parse from variant_label ("3 x 4 ft · Royal Blue") when options map lacked it
  if ((!size || !colour) && item.variant_label) {
    const parts = item.variant_label
      .split("·")
      .map((p) => p.trim())
      .filter(Boolean);
    if (!size && parts[0]) size = parts[0];
    if (!colour && parts.length > 1) colour = parts.slice(1).join(" · ");
  }

  const seriesId = dbMeta?.series_id ?? localProd?.frameSeries ?? localProd?.seriesId ?? null;
  const tagFrame = parseFrameTag(dbMeta?.tags ?? localProd?.tags);
  const frameKey = seriesId || tagFrame;
  const frameGrade =
    (frameKey ? FRAME_DISPLAY_MAP[frameKey] : null) ??
    cleanStr(dbMeta?.series_name) ??
    (seriesId ? getSeries(seriesId)?.name ?? null : null);

  const frameDetail = cleanStr(dbMeta?.frame) ?? cleanStr(localProd?.frame);
  const boardType = cleanStr(dbMeta?.board_type) ?? cleanStr(localProd?.boardType);
  const magnetic = dbMeta?.magnetic ?? localProd?.magnetic ?? false;
  const doubleSided = dbMeta?.double_sided ?? localProd?.doubleSided ?? false;

  const surfaceType =
    boardType === "ceramic"
      ? "Ceramic Steel"
      : magnetic
        ? "Magnetic"
        : boardType === "non-magnetic"
          ? "Non-Magnetic"
          : null;

  const surfaceDetail = cleanStr(dbMeta?.surface) ?? cleanStr(localProd?.surface);
  const colourHex = colour ? swatchHexForColour(colour) : null;

  const slug = cleanStr(item.slug) ?? cleanStr(dbMeta?.slug) ?? localProd?.slug ?? null;
  const rawImg = cleanStr(item.image) ?? localProd?.media[0]?.publicId ?? (slug ? localProductImages(slug)?.[0] ?? null : null);
  const thumbSrc = rawImg ? imageUrl(rawImg, { fit: "scale", width: 120 }) : null;

  return {
    size,
    colour,
    colourHex,
    frameGrade,
    frameDetail,
    surfaceType,
    surfaceDetail,
    doubleSided,
    extraOptions,
    thumbSrc,
    editHref: slug ? `/admin/products/${slug}/edit` : null,
    viewHref: slug ? productPath(slug) : null
  };
}

export function OrderItemSpecBadges({
  specs,
  compact = false
}: {
  specs: ResolvedOrderItemSpecs;
  compact?: boolean;
}) {
  const pillCls = compact
    ? "inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[0.6875rem] font-medium text-ink"
    : "inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-caption font-medium text-ink";

  return (
    <div className="flex flex-wrap items-center gap-1">
      {specs.frameGrade && (
        <span
          className={compact
            ? "inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold"
            : "inline-flex items-center rounded-full px-2.5 py-0.5 text-caption font-semibold"}
          style={{ backgroundColor: "var(--pm-paper-soft)", color: "var(--pm-paper-ink)" }}
          title={specs.frameDetail ?? undefined}
        >
          Frame: {specs.frameGrade}
        </span>
      )}
      {!specs.frameGrade && specs.frameDetail && (
        <span className={pillCls}>Frame: {specs.frameDetail}</span>
      )}
      {specs.size && <span className={pillCls}>Size: {specs.size}</span>}
      {specs.colour && (
        <span className={pillCls}>
          {specs.colourHex && (
            <span
              className="size-2.5 shrink-0 rounded-full ring-1 ring-ink/20"
              style={{ backgroundColor: specs.colourHex }}
              aria-hidden
            />
          )}
          Colour: {specs.colour}
        </span>
      )}
      {specs.surfaceType && <span className={pillCls}>{specs.surfaceType}</span>}
      {specs.doubleSided && <span className={pillCls}>Double-Sided</span>}
      {specs.extraOptions.map((opt) => (
        <span key={`${opt.key}-${opt.value}`} className={pillCls}>
          {opt.key}: {opt.value}
        </span>
      ))}
    </div>
  );
}

function CompactOrderLine({
  item,
  productMetaByKey,
  orderHref,
  showSpecs
}: {
  item: OrderItemLineData;
  productMetaByKey: Map<string, OrderProductMetaData>;
  orderHref: string;
  showSpecs: boolean;
}) {
  const meta =
    (item.product_id ? productMetaByKey.get(item.product_id) : undefined) ??
    (item.slug ? productMetaByKey.get(item.slug) : undefined);
  const specs = resolveOrderItemSpecs(item, meta);
  const summaryParts = [specs.frameGrade ?? specs.frameDetail, specs.size, specs.colour].filter(Boolean);

  return (
    <div className="flex items-start gap-2.5 py-1.5 first:pt-0 last:pb-0">
      {specs.thumbSrc && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={specs.thumbSrc}
          alt={item.name}
          referrerPolicy="no-referrer"
          className="size-9 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-line/60"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <Link href={orderHref} className="text-caption font-semibold text-ink hover:underline">
            {item.name}
          </Link>
          <span className="tabular rounded-full bg-subtle px-1.5 py-0.5 text-[0.6875rem] font-semibold text-ink">
            ×{item.quantity}
          </span>
        </div>
        {showSpecs ? (
          <div className="mt-1 flex flex-col gap-1">
            <OrderItemSpecBadges specs={specs} compact />
            {item.sku && <span className="font-mono text-[0.6875rem] text-muted">{item.sku}</span>}
          </div>
        ) : (
          (summaryParts.length > 0 || item.sku) && (
            <p className="mt-0.5 truncate text-[0.6875rem] text-muted">
              {summaryParts.join(" · ")}
              {summaryParts.length > 0 && item.sku ? " · " : ""}
              {item.sku ? <span className="font-mono">{item.sku}</span> : null}
            </p>
          )
        )}
      </div>
    </div>
  );
}

export function AdminOrderItemsCell({
  items,
  productMetaByKey,
  orderHref
}: {
  items: OrderItemLineData[];
  productMetaByKey: Map<string, OrderProductMetaData>;
  orderHref: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) return <span className="text-caption text-muted">—</span>;

  const hasMultiple = items.length > 1;
  const visibleItems = expanded || !hasMultiple ? items : [items[0]];
  const hiddenCount = items.length - 1;

  return (
    <div className="flex flex-col">
      <div className="divide-y divide-line/50">
        {visibleItems.map((item, idx) => (
          <CompactOrderLine
            key={item.id ?? `${item.sku ?? item.name}-${idx}`}
            item={item}
            productMetaByKey={productMetaByKey}
            orderHref={orderHref}
            showSpecs={expanded || !hasMultiple}
          />
        ))}
      </div>

      {hasMultiple && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-medium text-ink transition-colors hover:bg-hair"
        >
          {expanded ? (
            <>
              <ChevronUp className="size-3" aria-hidden />
              <span>Show less</span>
            </>
          ) : (
            <>
              <ChevronDown className="size-3" aria-hidden />
              <span>
                +{hiddenCount} more product{hiddenCount > 1 ? "s" : ""} · Expand
              </span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
