"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Play, Share2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { BrokenImageFallback, MediaImg, ProductImage } from "@/components/ui/ProductImage";
import { cloudinaryLoader, imageUrl, videoPoster, videoUrl, galleryLoader, zoomLoader } from "@/lib/media";
import { resolveProductGallery } from "@/lib/catalog";
import { classNames } from "@/lib/format";
import type { Product, Variant } from "@/types";

/**
 * Product gallery: a vertical rail of thumbnails beside a large frame,
 * with a share action above it and a full-view lightbox below. Hovering a
 * thumbnail previews it; clicking or tapping pins it.
 */
const ZOOM = 2.5;
const LENS = 240;
const LENS_RADIUS = LENS / 2;

export function Gallery({
  product,
  selectedVariant = null,
  selectedColour = null
}: {
  product: Product;
  selectedVariant?: Variant | null;
  selectedColour?: string | null;
}) {
  const [active, setActive] = useState(0);
  const [pointer, setPointer] = useState<{ x: number; y: number; fx: number; fy: number; w: number; h: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const thumbRefs = useRef<Record<string, HTMLImageElement | null>>({});

  const markFailed = useCallback((id: string) => {
    setFailedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const rawMedia = useMemo(
    () => resolveProductGallery(product, selectedVariant, selectedColour),
    [product, selectedVariant, selectedColour]
  );
  const variantKey = selectedVariant?.id ?? "";

  useEffect(() => {
    setActive(0);
    setPlaying(false);
  }, [product.slug, variantKey, selectedColour]);

  // Catch any SSR-rendered image that finished failing before client hydration attached onError.
  useEffect(() => {
    for (const [id, img] of Object.entries(thumbRefs.current)) {
      if (img && img.complete && img.naturalWidth === 0) {
        markFailed(id);
      }
    }
  }, [rawMedia, markFailed]);

  const media = rawMedia.filter((asset, idx) => idx === 0 || !failedIds[asset.publicId]);
  const safeActive = active < media.length ? active : 0;
  const current = media[safeActive] ?? media[0] ?? null;
  const lightboxAsset = lightboxIndex !== null ? media[lightboxIndex] ?? media[0] ?? null : null;

  if (!current) {
    return (
      <ProductImage
        asset={null}
        sizes="100vw"
        name={product.name}
        categoryId={product.categoryId}
        className="aspect-square w-full"
        preset="gallery"
      />
    );
  }

  const trackPointer = (event: React.MouseEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    const rect = img.getBoundingClientRect();
    const naturalWidth = img.naturalWidth || rect.width;
    const naturalHeight = img.naturalHeight || rect.height;
    const scale = Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
    const drawnWidth = naturalWidth * scale;
    const drawnHeight = naturalHeight * scale;
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    // Position inside the drawn photo, ignoring the letterbox from object-contain.
    const x = clamp((event.clientX - rect.left - (rect.width - drawnWidth) / 2) / drawnWidth);
    const y = clamp((event.clientY - rect.top - (rect.height - drawnHeight) / 2) / drawnHeight);
    setPointer({
      x,
      y,
      fx: clamp((event.clientX - rect.left) / rect.width),
      fy: clamp((event.clientY - rect.top) / rect.height),
      w: rect.width,
      h: rect.height
    });
    setOrigin(`${x * 100}% ${y * 100}%`);
  };

  const clearPointer = () => {
    setZoomed(false);
    setPointer(null);
  };

  const preview = (index: number) => {
    setActive(index);
    setPlaying(false);
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
      window.setTimeout(() => setShareNote(""), 2500);
    } catch {
      setShareNote("Copy the address bar to share this page");
    }
  };

  const hasMultipleMedia = media.length + (product.videoId ? 1 : 0) > 1;

  return (
    <div className="flex min-w-0 flex-col gap-2.5 lg:flex-row lg:items-start lg:gap-4">
      <div
        className={classNames(
          "order-2 gap-2 overflow-x-auto pb-1 no-scrollbar max-lg:-mx-md max-lg:px-md lg:order-1 lg:max-h-[34rem] lg:w-[4.25rem] lg:shrink-0 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pb-0",
          hasMultipleMedia ? "flex" : "hidden lg:flex"
        )}
        aria-label={`${product.name} media`}
      >
        {media.map((asset, index) => {
          const isSelected = !playing && index === safeActive;
          return (
            <button
              key={asset.publicId + index}
              type="button"
              onMouseEnter={() => preview(index)}
              onFocus={() => preview(index)}
              onClick={() => preview(index)}
              aria-current={isSelected}
              aria-label={`Show image ${index + 1} of ${media.length} for ${product.name}`}
              className={classNames(
                "relative aspect-square w-16 shrink-0 overflow-hidden rounded-xl bg-white transition-all lg:w-[4.25rem]",
                isSelected
                  ? "opacity-100 ring-0"
                  : "opacity-65 hover:opacity-100"
              )}
              style={
                isSelected
                  ? { backgroundColor: "var(--pm-paper-soft)" }
                  : undefined
              }
            >
              <MediaImg
                ref={(node) => {
                  thumbRefs.current[asset.publicId] = node;
                }}
                publicId={asset.publicId}
                src={imageUrl(asset.publicId, { fit: "scale", width: 160 })}
                alt=""
                width={160}
                height={160}
                loading="eager"
                loader={cloudinaryLoader}
                onError={() => markFailed(asset.publicId)}
                className={classNames(
                  "size-full object-contain mix-blend-multiply",
                  failedIds[asset.publicId] && "opacity-30"
                )}
              />
            </button>
          );
        })}

        {product.videoId && (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Play the video for ${product.name}`}
            className={classNames(
              "relative aspect-square w-16 shrink-0 overflow-hidden rounded-xl bg-white transition-all lg:w-[4.25rem]",
              playing
                ? "opacity-100 after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-inset after:ring-ink/75"
                : "opacity-80 hover:opacity-100"
            )}
          >
            <MediaImg
              publicId={product.videoId}
              src={videoPoster(product.videoId)}
              alt=""
              width={160}
              height={160}
              loading="eager"
              loader={cloudinaryLoader}
              className="absolute inset-0 size-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-scrim/20">
              <span className="flex size-6 items-center justify-center rounded-full bg-page/95 text-ink">
                <Play className="size-2.5 fill-current" aria-hidden />
              </span>
            </span>
            <span className="absolute inset-x-0 bottom-0 bg-scrim/85 py-0.5 text-center text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-onprimary">
              Video
            </span>
          </button>
        )}
      </div>

      <div className="order-1 min-w-0 flex-1 lg:order-2">
        <div className="relative overflow-hidden rounded-2xl bg-white p-1.5 sm:p-2">
          {playing && product.videoId ? (
            <video
              src={videoUrl(product.videoId)}
              poster={videoPoster(product.videoId, { width: 1200 })}
              controls
              playsInline
              preload="metadata"
              className="aspect-[4/3] w-full rounded-xl bg-subtle object-contain"
              aria-label={`Plusmark product video for ${product.name}`}
            />
          ) : failedIds[current.publicId] ? (
            <div className="aspect-[4/3] w-full">
              <BrokenImageFallback label={`${product.name} image unavailable`} />
            </div>
          ) : (
            <MediaImg
              publicId={current.publicId}
              src={imageUrl(current.publicId, { fit: "limit", width: 1200 })}
              alt={current.alt}
              width={1200}
              height={900}
              priority
              loader={galleryLoader}
              sizes="(max-width: 767px) 100vw, (max-width: 1023px) 52vw, 50vw"
              onMouseEnter={(event) => {
                setZoomed(true);
                trackPointer(event);
              }}
              onMouseLeave={clearPointer}
              onMouseMove={trackPointer}
              onError={() => markFailed(current.publicId)}
              onClick={() => setLightboxIndex(safeActive)}
              className={classNames(
                "aspect-[4/3] w-full cursor-zoom-in bg-white object-contain transition-transform duration-300",
                zoomed && "scale-[2] xl:scale-100"
              )}
              style={zoomed ? { transformOrigin: origin } : undefined}
            />
          )}

          <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
            <span className="sr-only" role="status" aria-live="polite">
              {shareNote}
            </span>
            {shareNote && (
              <span className="rounded-full bg-surface/95 px-2.5 py-1 text-caption font-medium text-ink shadow-sm">
                {shareNote}
              </span>
            )}
            <button
              type="button"
              onClick={share}
              aria-label={`Share ${product.name}`}
              className="flex size-9 items-center justify-center rounded-full bg-surface/90 text-ink/75 shadow-sm backdrop-blur-sm transition-colors hover:bg-subtle hover:text-ink"
            >
              <Share2 className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setLightboxIndex(playing ? 0 : safeActive)}
              aria-label={`View full size images for ${product.name}`}
              className="flex size-9 items-center justify-center rounded-full bg-surface/90 text-ink/75 shadow-sm backdrop-blur-sm transition-colors hover:bg-subtle hover:text-ink"
            >
              <Expand className="size-4" aria-hidden />
            </button>
          </div>

          {!playing && media.length > 1 && (
            <>
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-surface/90 px-2.5 py-1 text-[0.75rem] font-medium tabular text-ink shadow-sm md:hidden"
              >
                {safeActive + 1} / {media.length}
              </span>
              <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => preview((safeActive - 1 + media.length) % media.length)}
                  aria-label="Previous image"
                  className="flex size-9 items-center justify-center rounded-full bg-surface/95 text-ink shadow-sm transition-colors hover:bg-subtle"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => preview((safeActive + 1) % media.length)}
                  aria-label="Next image"
                  className="flex size-9 items-center justify-center rounded-full bg-surface/95 text-ink shadow-sm transition-colors hover:bg-subtle"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            </>
          )}

          {pointer && !playing && !failedIds[current.publicId] && (
            <div
              aria-hidden
              className="pointer-events-none absolute z-20 hidden -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-surface shadow-[0_18px_45px_-18px_rgb(var(--c-shadow)/0.4)] ring-1 ring-navy/15 xl:block"
              style={{
                width: LENS,
                height: LENS,
                left: `clamp(${LENS_RADIUS}px, ${pointer.fx * 100}%, calc(100% - ${LENS_RADIUS}px))`,
                top: `clamp(${LENS_RADIUS}px, ${pointer.fy * 100}%, calc(100% - ${LENS_RADIUS}px))`
              }}
            >
              <MediaImg
                publicId={current.publicId}
                src={imageUrl(current.publicId, { fit: "limit", width: 2000 })}
                alt=""
                width={2000}
                height={1500}
                loading="eager"
                loader={zoomLoader}
                className="absolute max-w-none object-contain"
                style={{
                  // Lay the photo out at the frame's own size, then scale it about
                  // the cursor so the lens shows a true ZOOM× crop of the frame.
                  width: pointer.w,
                  height: pointer.h,
                  left: LENS_RADIUS - pointer.fx * pointer.w,
                  top: LENS_RADIUS - pointer.fy * pointer.h,
                  transform: `scale(${ZOOM})`,
                  transformOrigin: `${pointer.fx * 100}% ${pointer.fy * 100}%`
                }}
              />
            </div>
          )}
        </div>
      </div>

      <Modal
        open={lightboxAsset !== null}
        onClose={() => setLightboxIndex(null)}
        title={product.name}
        description={lightboxAsset?.alt}
        size="lg"
      >
        {lightboxAsset && lightboxIndex !== null && (
          <div className="flex flex-col gap-3">
            <div className="relative flex items-center justify-center rounded-md bg-surface">
              {failedIds[lightboxAsset.publicId] ? (
                <div className="aspect-[4/3] w-full max-h-[64vh]">
                  <BrokenImageFallback label={`${product.name} image unavailable`} />
                </div>
              ) : (
                <MediaImg
                  publicId={lightboxAsset.publicId}
                  src={imageUrl(lightboxAsset.publicId, { fit: "limit", width: 2000 })}
                  alt={lightboxAsset.alt}
                  width={2000}
                  height={1500}
                  loading="eager"
                  loader={zoomLoader}
                  onError={() => markFailed(lightboxAsset.publicId)}
                  sizes="100vw"
                  className="max-h-[64vh] w-full object-contain"
                />
              )}
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex - 1 + media.length) % media.length)}
                aria-label="Previous image"
                className="absolute left-0 flex size-11 items-center justify-center rounded-md border border-line bg-surface text-ink hover:bg-subtle lg:size-9"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % media.length)}
                aria-label="Next image"
                className="absolute right-0 flex size-11 items-center justify-center rounded-md border border-line bg-surface text-ink hover:bg-subtle lg:size-9"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
            <div className="flex justify-center gap-2">
              {media.map((asset, index) => {
                if (index > 0 && failedIds[asset.publicId]) return null;
                return (
                  <button
                    key={`lightbox-${asset.publicId}-${index}`}
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    aria-label={`Show image ${index + 1} of ${media.length}`}
                    aria-current={index === lightboxIndex}
                    className={classNames(
                      "size-12 overflow-hidden rounded-sm border-2 bg-surface",
                      index === lightboxIndex ? "border-primary" : "border-line hover:border-line-strong"
                    )}
                  >
                    <MediaImg
                      publicId={asset.publicId}
                      src={imageUrl(asset.publicId, { fit: "scale", width: 96 })}
                      alt=""
                      width={96}
                      height={96}
                      loading="eager"
                      loader={cloudinaryLoader}
                      onError={() => markFailed(asset.publicId)}
                      className={classNames("size-full object-contain", failedIds[asset.publicId] && "opacity-30")}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
