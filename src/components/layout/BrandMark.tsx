"use client";

import Image from "next/image";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";

export function BrandMark({
  surface,
  sizes,
  className,
  priority = false
}: {
  surface: "surface" | "shell";
  sizes: string;
  className: string;
  priority?: boolean;
}) {
  const { surfaceIsDark, shellIsDark } = useStorefrontTheme();
  const useLightLogo = surface === "shell" ? shellIsDark : surfaceIsDark;

  return (
    <Image
      src={useLightLogo ? "/images/plusmark/brand/plusmark-white.webp" : "/images/plusmark/brand/plusmark.webp"}
      alt="Plusmark"
      width={652}
      height={useLightLogo ? 130 : 131}
      sizes={sizes}
      className={className}
      priority={priority}
    />
  );
}
