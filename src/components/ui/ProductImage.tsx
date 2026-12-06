"use client";

import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import Image, { type ImageLoader } from "next/image";
import { ImageOff } from "lucide-react";
import { blurDataUrl, cardLoader, cloudinaryLoader, galleryLoader, imageUrl, isCloudinaryPublicId } from "@/lib/media";
import type { MediaAsset } from "@/types";

export interface MediaImgProps extends Omit<ComponentPropsWithoutRef<"img">, "src"> {
  publicId: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  priority?: boolean;
  loader?: ImageLoader;
  blurDataURL?: string;
}

/**
 * Renders Next `<Image>` for Cloudinary / local optimized assets and a plain
 * `referrerPolicy="no-referrer"` `<img>` for external / Google Drive assets
 * so browsers never trigger Drive referrer rate limits or `<link rel="preload">` ORB errors.
 */
export const MediaImg = forwardRef<HTMLImageElement, MediaImgProps>(function MediaImg(
  { publicId, src, alt, width, height, sizes, priority = false, loader, blurDataURL, loading, ...rest },
  ref
) {
  if (!isCloudinaryPublicId(publicId)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        ref={ref}
        src={src}
        alt={alt}
        width={width}
        height={height}
        referrerPolicy="no-referrer"
        decoding="async"
        loading={loading ?? (priority ? "eager" : "lazy")}
        fetchPriority={priority ? "high" : undefined}
        {...rest}
      />
    );
  }
  return (
    <Image
      ref={ref}
      src={src}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      priority={priority}
      loader={loader ?? cloudinaryLoader}
      placeholder={blurDataURL ? "blur" : undefined}
      blurDataURL={blurDataURL}
      {...rest}
    />
  );
});

/**
 * Cloudinary already negotiates AVIF/WebP through f_auto, so these images are
 * rendered without a second transform by the Next optimizer.
 *
 * When a product has no photograph on the CDN yet, a labelled schematic
 * placeholder is drawn instead — never a stock photo pretending to be Plusmark.
 */
export function ProductImage({
  asset,
  sizes,
  priority = false,
  className,
  name,
  categoryId,
  preset = "card"
}: {
  asset: MediaAsset | null;
  sizes: string;
  priority?: boolean;
  className?: string;
  name: string;
  categoryId?: string;
  preset?: "card" | "gallery" | "thumb";
}) {
  const [failedId, setFailedId] = useState<string | null>(null);

  if (!asset || failedId === asset.publicId) {
    return (
      <PhotoPending className={className} name={name} categoryId={categoryId} />
    );
  }

  const loader = preset === "gallery" ? galleryLoader : preset === "thumb" ? cloudinaryLoader : cardLoader;
  return (
    <MediaImg
      publicId={asset.publicId}
      src={imageUrl(asset.publicId, { fit: "limit", width: asset.width })}
      alt={asset.alt}
      sizes={sizes}
      width={asset.width}
      height={asset.height}
      priority={priority}
      loader={loader}
      blurDataURL={blurDataUrl(asset.publicId)}
      onError={() => setFailedId(asset.publicId)}
      className={className}
    />
  );
}

/**
 * A missing CDN asset is a real state of this catalogue, not a design decision,
 * so it degrades to the same honest "photograph pending" panel. Kept as state
 * rather than an onError handler because event handlers cannot cross the
 * server/client component boundary.
 */
export function PlainImage({
  publicId,
  alt,
  sizes,
  className,
  priority = false,
  fit = "fill",
  width,
  height,
  pendingLabel
}: {
  publicId: string;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
  fit?: "fill" | "scale";
  width?: number;
  height?: number;
  /** When set, a failed load swaps to the pending panel instead of a broken image. */
  pendingLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed && pendingLabel) {
    return <PhotoPending className={className} name={pendingLabel} />;
  }
  if (failed) {
    return (
      <div className={className}>
        <BrokenImageFallback label={alt} />
      </div>
    );
  }

  return (
    <MediaImg
      publicId={publicId}
      src={imageUrl(publicId, { fit, width, height })}
      alt={alt}
      width={width ?? 1200}
      height={height ?? 900}
      sizes={sizes}
      priority={priority}
      loader={cloudinaryLoader}
      blurDataURL={blurDataUrl(publicId)}
      className={className}
      onError={() => {
        setFailed(true);
      }}
    />
  );
}

export function PhotoPending({
  className,
  name,
  categoryId
}: {
  className?: string;
  name: string;
  categoryId?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 bg-subtle/70 text-center ${className ?? ""}`}>
      <BoardGlyph categoryId={categoryId} />
      <p className="max-w-[16rem] px-3 text-caption leading-snug text-muted">Photograph pending</p>
      <p className="sr-only">{name}</p>
    </div>
  );
}

function BoardGlyph({ categoryId }: { categoryId?: string }) {
  const landscape = categoryId === "school-benches" || categoryId === "board-stands";
  return (
    <svg
      viewBox="0 0 64 64"
      className={landscape ? "h-10 w-14" : "h-12 w-12"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden
    >
      <rect x="8" y="12" width="48" height="34" rx="1.5" className="text-hair-strong" />
      <rect x="12.5" y="16.5" width="39" height="25" className="text-hair" />
      <path d="M22 50v6M42 50v6" className="text-hair-strong" />
    </svg>
  );
}

export function BrokenImageFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-subtle/60 text-muted">
      <ImageOff className="size-5" aria-hidden />
      <p className="text-caption">{label}</p>
    </div>
  );
}
