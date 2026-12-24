/**
 * Domain types for the Plusmark storefront.
 *
 * These interfaces mirror the shape the future Supabase/PostgreSQL schema is
 * expected to return, so mock data can be swapped for real queries without
 * touching components. Nothing here is authoritative for prices, stock,
 * payment status or permissions — that belongs to the server.
 */

export type IsoDate = string;
export type PublicId = string;

/** How a variant's price is obtained. Plusmark publishes no list prices. */
export type PriceMode = "fixed" | "on_request";

export interface Money {
  amountInr: number;
  /** True when the figure comes from the prototype rate card, not Plusmark. */
  demo: boolean;
}

export interface ProductSize {
  id: string;
  label: string;
  widthCm: number | null;
  heightCm: number | null;
}

export interface MediaAsset {
  publicId: PublicId;
  alt: string;
  width: number;
  height: number;
  /** "product" = product photo/render, "video-poster" = video frame, "a_plus" = A+ story panel. */
  source: "product" | "video-poster" | "industry" | "a_plus";
}

export interface Variant {
  id: string;
  productId: string;
  sku: string;
  size: ProductSize;
  priceMode: PriceMode;
  /** null whenever priceMode is "on_request". */
  priceInr: number | null;
  compareAtInr: number | null;
  stock: number | null;
  trackInventory: boolean;
  available: boolean;
  leadTimeDays: number | null;
  /** How many boards one unit of this variant contains. Defaults to 1. */
  packQty?: number;
  /** Colour-specific SKU overrides (e.g. Notice Boards by cloth colour). */
  colourSkus?: Record<string, string>;
  /** Carton / packaging dimensions (L × W × H cm). */
  packageCm?: string | null;
  /** Shipping weight in kg. */
  weightKg?: number | null;
  /** Core construction for this specific size (e.g. 750-Density Wood Base vs Particle Base). */
  coreType?: string | null;
  imageOverride?: MediaAsset;
}

/** Construction type, independent of the writing surface. */
export type BoardType = "non-magnetic" | "magnetic" | "ceramic" | "n/a";
export type SurfaceKind = "marker" | "chalk" | "pin-up" | "other";

/** How hard a board is expected to be used, as stated by its series. */
export type UsageLevel = "light" | "regular" | "daily-intensive";

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  seriesId: string | null;
  /** Normalized key grouping equivalent boards across the 4 frame series. */
  frameGroupKey?: string | null;
  /** Frame series identifier when not bound to main catalog series grouping. */
  frameSeries?: string | null;
  /** Explicit product slugs linked into this product's Frame Switcher via Admin. */
  frameLinks?: string[];
  /** Optional tier ID (`metallic-premium`, `eco-premium`, etc.) mapped to each linked slug. */
  frameLinkTiers?: Record<string, string>;
  /** Custom label shown on this product's Frame Switcher pill (e.g. "Aluminum 45mm"). */
  frameLabel?: string | null;
  subcategoryIds: string[];
  surface: string | null;
  frame: string | null;
  corners: string | null;
  magnetic: boolean;
  doubleSided: boolean;
  boardType: BoardType;
  surfaceKind: SurfaceKind;
  blurb: string;
  description: string;
  /** Key product highlight bullets (e.g. from product flat files). */
  highlights?: string[];
  /** Spec rows supplied by Plusmark's own product data. */
  specs: ProductSpec[];
  /** Selectable finishes / colours for this product (e.g. Notice Board velvet colours). */
  colours?: string[];
  /** Search and merchandising tags. */
  tags?: string[];
  /** SEO keywords for metadata and internal catalog search. */
  keywords?: string[];
  /** Manufacturer warranty statement. */
  warranty?: string | null;
  /** Recommended applications / spaces. */
  recommendedUses?: string[];
  /** Intended buyer roles / audiences. */
  targetAudience?: string[];
  /** Custom SEO document title override. */
  seoTitle?: string | null;
  /** Custom SEO meta description override. */
  seoDescription?: string | null;
  /** Optional Google Merchant product taxonomy path. */
  googleProductCategory?: string | null;
  /** Optional EAN/UPC/GTIN barcode. */
  gtin?: string | null;
  media: MediaAsset[];
  /** Product story / A+ listing banners managed per product. */
  aPlusMedia?: MediaAsset[];
  videoId: PublicId | null;
  variants: Variant[];
  priceMode: PriceMode;
  gstRatePercent: number;
  hsnCode: string | null;
  /** Retail minimum is always 1 — never a bulk floor. */
  minimumOrderQuantity: 1;
  /** Quantity at which the bulk-quote path is suggested. */
  bulkSuggestionQuantity: number;
  /** Enquiry-only products cannot be added to the cart. */
  enquiryOnly: boolean;
  /** A catalogue record waiting on specs, sizes, dimensions or photography. */
  needsData: boolean;
  published: boolean;
  featured: boolean;
  amazonUrl?: string | null;
  amazonPriceInr?: number | null;
  flipkartUrl?: string | null;
  flipkartPriceInr?: number | null;
  createdAt: IsoDate;
}

export interface Subcategory {
  id: string;
  name: string;
  image: PublicId | null;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  subject: string;
  image: PublicId | null;
  subcategories: Subcategory[];
}

export type CollectionGroupKind = "collection" | "series";

export interface Series {
  id: string;
  name: string;
  /** Whether admin chooses to display/label this grouping as "Collection" or "Series". */
  kind?: CollectionGroupKind;
  blurb?: string | null;
  image?: PublicId | null;
  active?: boolean;
  rank: number;
  surface: string;
  frame: string;
  corners: string;
  sizes: string[];
}

/* ---------------------------------- Cart --------------------------------- */

export interface CartLine {
  id: string;
  productId: string;
  variantId: string;
  /** Published colour the shopper picked, when the product offers a list. */
  colour?: string | null;
  quantity: number;
  addedAt: IsoDate;
}

export interface CartLineView extends CartLine {
  product: Product;
  /** null when the stored variant no longer exists in the catalogue. */
  variant: Variant | null;
  lineTotalInr: number | null;
  /** Set when the stored variant no longer exists or is unavailable. */
  problem: "unavailable" | "unknown_variant" | null;
}

export interface CartTotals {
  subtotalInr: number | null;
  discountInr: number;
  gstInr: number;
  shippingInr: number | null;
  totalInr: number | null;
  pricingIncomplete: boolean;
}

/* -------------------------------- Accounts ------------------------------- */

export type CustomerType = "retail" | "institution" | "dealer";

/** A retail customer. Profile, addresses and boards live in Supabase. */
export interface CustomerAccount {
  id: string;
  email: string;
  role: "customer" | "admin";
  fullName: string;
  phone: string | null;
  addresses: AddressBookEntry[];
  createdAt: IsoDate;
}

export interface AddressBookEntry {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  businessName?: string | null;
  gstin?: string | null;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
}

/* --------------------------------- Orders -------------------------------- */

export type OrderStatus =
  | "placed"
  | "payment_pending"
  | "payment_failed"
  | "confirmed"
  | "ready_to_pack"
  | "packed"
  | "processing"
  | "ready_to_dispatch"
  | "dispatched"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "refund_processing"
  | "refunded";

export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "refunded";

export type ShipmentStatus =
  | "pending"
  | "dispatched"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "failed"
  | "returned";

export interface OrderLine {
  id: string;
  productId?: string | null;
  name: string;
  slug: string;
  variantLabel: string;
  sku: string;
  /** The storefront variant id, so the server can find the exact variant (SKU codes repeat across products). */
  variantId?: string;
  /** Colour the shopper picked from the published list. */
  colour?: string | null;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

export interface Order {
  id: string;
  reference: string;
  customerId: string | null;
  email: string;
  placedAt: IsoDate;
  paidAt?: IsoDate | null;
  deliveredAt?: IsoDate | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: "razorpay" | "cod_placeholder" | "quotation_invoice";
  lines: OrderLine[];
  totals: CartTotals;
  shippingAddress: AddressBookEntry;
  billingAddress: AddressBookEntry;
  shipment: Shipment | null;
  events?: ShipmentEvent[];
  cancelledFromStatus?: OrderStatus | null;
  couponCode: string | null;
  invoiceNumber?: string | null;
  trackingUrl?: string | null;
  returnReason?: string | null;
  cancelledAt?: IsoDate | null;
  refundedInr?: number;
  cancellationNote?: string | null;
  shippingMethodId?: string;
  isDemo: boolean;
}

export interface ShipmentCheckpoint {
  at: IsoDate;
  status: string;
  location: string | null;
  activity: string;
}

export interface Shipment {
  awb: string | null;
  carrier: string | null;
  serviceName?: string | null;
  provider?: string | null;
  status?: ShipmentStatus;
  etaFrom: IsoDate | null;
  etaTo: IsoDate | null;
  lastTrackedAt?: IsoDate | null;
  checkpoints?: ShipmentCheckpoint[];
  events: ShipmentEvent[];
}

export interface ShipmentEvent {
  at: IsoDate;
  status: OrderStatus;
  note: string;
  location: string | null;
}

/* ------------------------------- Quotations ------------------------------ */

export type EnquiryStatus = "new" | "contacted" | "quote_sent" | "negotiation" | "accepted" | "rejected";

export interface EnquiryLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  note: string | null;
}

export interface BulkEnquiry {
  id: string;
  reference: string;
  createdAt: IsoDate;
  status: EnquiryStatus;
  contactName: string;
  email: string;
  phone: string;
  organisationName: string;
  customerType: "school" | "college" | "office" | "factory" | "coaching" | "dealer" | "government" | "other";
  gstin: string | null;
  city: string;
  pincode: string;
  lines: EnquiryLine[];
  additionalRequirements: string | null;
  attachmentName: string | null;
  internalNotes: InternalNote[];
  quotationId: string | null;
  isDemo: true;
}

export interface InternalNote {
  id: string;
  at: IsoDate;
  author: string;
  body: string;
}

export interface QuotationLine {
  id: string;
  label: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

export interface Quotation {
  id: string;
  reference: string;
  enquiryId: string;
  issuedAt: IsoDate;
  validUntil: IsoDate;
  lines: QuotationLine[];
  discountInr: number;
  gstPercent: number;
  shippingInr: number;
  totalInr: number;
  status: "draft" | "sent" | "accepted" | "rejected" | "converted";
  terms: string;
  orderId: string | null;
  isDemo: true;
}

/* --------------------------- Content & support --------------------------- */

export interface Review {
  id: string;
  productName: string;
  productSlug: string;
  author: string;
  rating: number;
  body: string;
  verifiedPurchase: boolean;
  createdAt: IsoDate;
  status: "published" | "pending" | "rejected";
  isDemo: true;
}

export interface FaqItem {
  id: string;
  section: string;
  question: string;
  answer: string;
  source: "verified" | "demo";
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  kind: "percent" | "flat";
  value: number;
  minimumOrderInr: number;
  active: boolean;
  startsAt: IsoDate;
  endsAt: IsoDate;
  usageLimit: number | null;
  usedCount: number;
}

export interface ShippingMethod {
  id: string;
  name: string;
  description: string;
  priceInr: number | null;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  available: boolean;
  configured: boolean;
  /** Dispatch is free once the discounted subtotal reaches this amount. */
  freeOverInr?: number | null;
  /** GST charged on the dispatch fee itself. */
  gstRatePercent?: number;
}

export interface PaymentRecord {
  id: string;
  orderReference: string;
  gateway: "razorpay";
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  amountInr: number;
  status: PaymentStatus;
  mode: "demo";
  at: IsoDate;
}

export interface InventoryRow {
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  sku: string;
  sizeLabel: string;
  stock: number | null;
  trackInventory: boolean;
  lowStockThreshold: number;
  updatedAt: IsoDate;
}

export interface AnnouncementBar {
  text: string;
  linkHref: string | null;
  linkLabel: string | null;
  active: boolean;
}

export interface HeroContent {
  eyebrow: string;
  headline: string;
  supporting: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  imagePublicId: PublicId;
  imageAlt: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  customerType: CustomerType;
  organisationName: string | null;
  city: string | null;
  orderCount: number;
  lifetimeValueInr: number;
  status: "active" | "blocked";
  joinedAt: IsoDate;
  isDemo: true;
}

/* --------------------------------- Search -------------------------------- */

export interface SearchSuggestion {
  kind: "product" | "category" | "series";
  label: string;
  sublabel: string | null;
  href: string;
  imagePublicId: PublicId | null;
}

/* -------------------------------- Filters -------------------------------- */

export interface ProductFilterState {
  categoryId: string | null;
  subcategoryId: string | null;
  seriesIds: string[];
  boardType: "any" | "non-magnetic" | "magnetic" | "ceramic";
  surfaceKind: "any" | "marker" | "chalk" | "pin-up" | "other";
  magnetic: "any" | "yes" | "no";
  doubleSided: "any" | "yes" | "no";
  sizeIds: string[];
  priceBand: PriceBand | null;
  availability: "any" | "in_stock" | "on_request";
  inStockOnly: boolean;
  query: string;
}

export type PriceBand = "under_2000" | "2000_5000" | "5000_10000" | "over_10000" | "on_request";

export type SortKey = "featured" | "price_asc" | "price_desc" | "newest" | "popular" | "name_asc";
