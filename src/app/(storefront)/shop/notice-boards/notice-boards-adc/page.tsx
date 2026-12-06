import type { Metadata } from "next";
import { StaticRedirectNotice } from "@/components/ui/StaticRedirectNotice";

export const metadata: Metadata = {
  title: "Acrylic Door Cover Notice Boards",
  robots: { index: false, follow: true }
};

export default function LegacyNoticeBoardsAdcPage() {
  return (
    <StaticRedirectNotice
      to="/shop/acrylic-door-cover-notice-boards"
      label="Acrylic Door Cover Notice Boards"
    />
  );
}
