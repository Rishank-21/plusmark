import {
  Activity,
  BarChart3,
  Boxes,
  CreditCard,
  FileText,
  FolderTree,
  Globe,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LayoutList,
  Layers,
  Package,
  Palette,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Ticket,
  TrendingUp,
  Truck,
  Undo2,
  Users,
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

/**
 * Clean, categorized navigation matching how Plusmark actually operates:
 * Overview → Orders & Delivery → Payments & Security → Website Products →
 * Website Design & SEO → Customers & Offers → Store Settings.
 */
export const ADMIN_NAV: AdminNavSection[] = [
  {
    id: "overview",
    title: "Overview",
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
    id: "orders_delivery",
    title: "Orders & Delivery",
    icon: Truck,
    defaultOpen: true,
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag, keywords: "packed dispatch shipping invoices status", badgeKey: "to_ship" },
      { href: "/admin/logistics", label: "Shiprocket & Delivery", icon: Truck, keywords: "shipping 3pl shiprocket delhivery amazon awb tracking labels auto assign" },
      { href: "/admin/returns", label: "Returns & Refunds", icon: Undo2, keywords: "rmas exchanges rto", badgeKey: "open_returns" }
    ]
  },
  {
    id: "payments_security",
    title: "Payments & Security",
    icon: CreditCard,
    defaultOpen: true,
    items: [
      { href: "/admin/payments", label: "Payments & Refunds", icon: CreditCard, keywords: "razorpay cod settlement transactions", badgeKey: "awaiting_payment" },
      { href: "/admin/payments?tab=keys", label: "Razorpay Keys (TOTP)", icon: KeyRound, keywords: "api key secret swap replace webhook totp" },
      { href: "/admin/settings?tab=cancel", label: "Cancel & Refund Rules", icon: ShieldCheck, keywords: "cancellation charges auto refund policy" }
    ]
  },
  {
    id: "website_products",
    title: "Website Products",
    icon: Package,
    defaultOpen: true,
    items: [
      { href: "/admin/products", label: "Products & Pricing", icon: Package, keywords: "sku pricing discount import excel weight size" },
      { href: "/admin/categories", label: "Categories", icon: FolderTree, keywords: "taxonomy hierarchy menu" },
      { href: "/admin/collections", label: "Collections & Series", icon: Layers, keywords: "series comparison grades" },
      { href: "/admin/inventory", label: "Inventory & Stock", icon: Boxes, keywords: "stock warehouse low threshold", badgeKey: "low_stock" }
    ]
  },
  {
    id: "website_design",
    title: "Website Design & SEO",
    icon: Store,
    defaultOpen: true,
    items: [
      { href: "/admin/hero", label: "Hero & Offer Posters", icon: ImageIcon, keywords: "banners slides offer campaigns board10" },
      { href: "/admin/navigation", label: "Header & Menus", icon: LayoutList, keywords: "menu announcement mega menu" },
      { href: "/admin/theme", label: "Theme & Offer Strip", icon: Palette, keywords: "offer strip scrolling ticker announcement bar palette styling" },
      { href: "/admin/policies", label: "Privacy, Terms & Policies", icon: FileText, keywords: "privacy policy terms conditions shipping replacement return exchange edit text last updated" },
      { href: "/admin/seo", label: "SEO & Google Feed", icon: Globe, keywords: "seo meta title description keywords google merchant feed sitemap search console" }
    ]
  },
  {
    id: "customers_offers",
    title: "Customers & Offers",
    icon: Users,
    defaultOpen: false,
    items: [
      { href: "/admin/customers", label: "Customers", icon: Users, keywords: "buyers profiles history" },
      { href: "/admin/coupons", label: "Coupons & Offers", icon: Ticket, keywords: "promo codes board10 flat100" },
      { href: "/admin/reviews", label: "Reviews", icon: Star, keywords: "ratings moderation" }
    ]
  },
  {
    id: "store_settings",
    title: "Store Settings",
    icon: Settings,
    defaultOpen: false,
    items: [
      { href: "/admin/settings?tab=general", label: "Store & Billing", icon: Settings, keywords: "gst seller tax address cod invoice" },
      { href: "/admin/settings?tab=fulfilment", label: "Dispatch & Alerts", icon: Truck, keywords: "auto dispatch alerts notifications" },
      { href: "/admin/settings?tab=shipping", label: "Delivery Charges", icon: Truck, keywords: "shipping zones flat fee free shipping" },
      { href: "/admin/settings?tab=team", label: "Emails & Team", icon: Users, keywords: "admin users roles email outbox" }
    ]
  }
];

export const ADMIN_AREA_LABELS: Record<string, string> = {
  "": "Dashboard & Analytics",
  live: "Live Store & Carts",
  login: "Sign in",
  agent: "AI Copilot",
  products: "Products & Pricing",
  categories: "Categories",
  collections: "Collections & Series",
  navigation: "Header & Menus",
  inventory: "Inventory & Stock",
  orders: "Orders",
  logistics: "Shiprocket & Delivery",
  returns: "Returns & Refunds",
  customers: "Customers",
  coupons: "Coupons & Offers",
  reviews: "Reviews",
  payments: "Payments & Razorpay Keys",
  reports: "Reports & Exports",
  hero: "Hero & Offer Posters",
  theme: "Theme & Offer Strip",
  policies: "Privacy, Terms & Policies",
  seo: "SEO & Google Feed",
  settings: "Store Settings"
};

export function isAdminArea(value: string): value is keyof typeof ADMIN_AREA_LABELS {
  return Object.prototype.hasOwnProperty.call(ADMIN_AREA_LABELS, value);
}
