import {
  Activity,
  BarChart3,
  Boxes,
  CreditCard,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutList,
  Layers,
  Package,
  Palette,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Ticket,
  TrendingUp,
  Truck,
  Undo2,
  Users,
  Globe,
  type LucideIcon
} from "lucide-react";

export type AdminBadgeKey = "to_ship" | "open_returns" | "awaiting_payment" | "low_stock";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
  badgeKey?: AdminBadgeKey;
}

export interface AdminNavSection {
  id: string;
  title: string;
  icon: LucideIcon;
  defaultOpen?: boolean;
  items: AdminNavItem[];
}

/** Categorized navigation groups for the Plusmark Admin sidebar. */
export const ADMIN_NAV: AdminNavSection[] = [
  {
    id: "analytics",
    title: "Analytics & AI",
    icon: TrendingUp,
    defaultOpen: true,
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, keywords: "charts graphs overview kpi metrics" },
      { href: "/admin/live", label: "Live Store & Carts", icon: Activity, keywords: "live traffic visitors users trending add to cart active carts wishlist funnel" },
      { href: "/admin/reports", label: "Reports & CSV", icon: BarChart3, keywords: "gst export sales cohorts analytics" },
      { href: "/admin/agent", label: "AI Copilot", icon: Sparkles, keywords: "assistant chat insights" }
    ]
  },
  {
    id: "sales",
    title: "Sales & Orders",
    icon: ShoppingBag,
    defaultOpen: true,
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag, keywords: "dispatch shipping invoices", badgeKey: "to_ship" },
      { href: "/admin/logistics", label: "Shipping", icon: Truck, keywords: "shipping 3pl shiprocket delhivery amazon awb tracking labels ready to dispatch" },
      { href: "/admin/returns", label: "Returns & Refunds", icon: Undo2, keywords: "rmas exchanges", badgeKey: "open_returns" },
      { href: "/admin/payments", label: "Payments", icon: CreditCard, keywords: "razorpay cod settlement", badgeKey: "awaiting_payment" }
    ]
  },
  {
    id: "catalogue",
    title: "Catalogue & Stock",
    icon: Package,
    defaultOpen: true,
    items: [
      { href: "/admin/products", label: "Products", icon: Package, keywords: "sku pricing discount import excel" },
      { href: "/admin/inventory", label: "Inventory", icon: Boxes, keywords: "stock warehouse low threshold", badgeKey: "low_stock" },
      { href: "/admin/categories", label: "Categories", icon: FolderTree, keywords: "taxonomy hierarchy" },
      { href: "/admin/collections", label: "Collections & Series", icon: Layers, keywords: "series comparison grades" }
    ]
  },
  {
    id: "customers",
    title: "Customers & Offers",
    icon: Users,
    defaultOpen: true,
    items: [
      { href: "/admin/customers", label: "Customers", icon: Users, keywords: "buyers profiles history" },
      { href: "/admin/coupons", label: "Coupons & Offers", icon: Ticket, keywords: "promo codes board10" },
      { href: "/admin/reviews", label: "Reviews", icon: Star, keywords: "ratings moderation" }
    ]
  },
  {
    id: "storefront",
    title: "Storefront Design",
    icon: Store,
    defaultOpen: true,
    items: [
      { href: "/admin/hero", label: "Hero & Posters", icon: ImageIcon, keywords: "banners slides offer campaigns" },
      { href: "/admin/navigation", label: "Header Strip", icon: LayoutList, keywords: "menu announcement mega menu" },
      { href: "/admin/theme", label: "Theme & Offer Strip", icon: Palette, keywords: "offer strip scrolling ticker announcement bar dark mode palette styling" },
      { href: "/admin/seo", label: "SEO & Google Merchant", icon: Globe, keywords: "seo meta title description keywords google merchant feed sitemap search console" }
    ]
  },
  {
    id: "system",
    title: "System",
    icon: Settings,
    defaultOpen: false,
    items: [
      { href: "/admin/settings", label: "Settings & Team", icon: Settings, keywords: "gst seller tax shipping team roles" }
    ]
  }
];

export const ADMIN_AREA_LABELS: Record<string, string> = {
  "": "Dashboard & Analytics",
  live: "Live Store & Carts",
  login: "Sign in",
  agent: "AI Copilot",
  products: "Products",
  categories: "Categories",
  collections: "Collections & Series",
  navigation: "Header Navigation",
  inventory: "Inventory",
  orders: "Orders",
  logistics: "Shipping",
  returns: "Returns & Refunds",
  customers: "Customers",
  coupons: "Coupons & Offers",
  reviews: "Reviews",
  payments: "Payments",
  reports: "Reports & Exports",
  hero: "Hero & Posters",
  theme: "Theme & Offer Strip",
  seo: "SEO & Google Merchant",
  settings: "Settings & Team"
};

export function isAdminArea(value: string): value is keyof typeof ADMIN_AREA_LABELS {
  return Object.prototype.hasOwnProperty.call(ADMIN_AREA_LABELS, value);
}
