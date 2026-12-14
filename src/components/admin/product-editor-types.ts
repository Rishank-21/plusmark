import type { BoardType, CollectionGroupKind, SurfaceKind } from "@/types";

export interface OptionValue {
  value: string;
  swatch_hex: string;
  width_cm: string;
  height_cm: string;
}

export interface Option {
  name: string;
  kind: "size" | "color" | "custom";
  values: OptionValue[];
  priceBy: Record<string, string>;
}

export interface Variant {
  id?: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price_inr: string;
  compare_at_inr: string;
  cost_inr: string;
  stock: string;
  available: boolean;
  track_inventory: boolean;
  allow_backorder: boolean;
  low_stock_threshold: string;
  pack_qty: string;
  lead_time_days: string;
  weight_g: string;
  length_cm: string;
  breadth_cm: string;
  height_cm: string;
  image_public_id: string;
}

export interface MediaItem {
  public_id: string;
  alt: string;
  source?: string;
}

export interface SpecRow {
  label: string;
  value: string;
}

export interface ProductFormState {
  slug: string;
  name: string;
  brand: string;
  category_id: string;
  series_id: string;
  subcategory_ids: string[];
  surface: string;
  frame: string;
  corners: string;
  magnetic: boolean;
  double_sided: boolean;
  board_type: BoardType;
  surface_kind: SurfaceKind;
  blurb: string;
  description: string;
  video_id: string;
  tags: string;
  price_mode: string;
  gst_rate: string;
  hsn_code: string;
  minimum_order_quantity: string;
  bulk_suggestion_quantity: string;
  enquiry_only: boolean;
  needs_data: boolean;
  published: boolean;
  featured: boolean;
  seo_title: string;
  seo_description: string;
  google_product_category: string;
  gtin: string;
  amazon_url: string;
  amazon_price_inr: string;
  flipkart_url: string;
  flipkart_price_inr: string;
  marketplace_updated_at: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  parent_id: string | null;
  default_gst_rate?: number | null;
}

export interface SeriesRecord {
  id: string;
  name: string;
  kind?: CollectionGroupKind | null;
  surface?: string | null;
  frame?: string | null;
  corners?: string | null;
  sizes?: string[] | null;
}

export interface RelatedProductCandidate {
  id: string;
  name: string;
  slug: string;
  category_id?: string;
  series_id?: string | null;
  board_type?: string;
  surface_kind?: string;
  double_sided?: boolean;
  magnetic?: boolean;
  surface?: string | null;
  frame?: string | null;
  corners?: string | null;
  tags?: string[] | null;
  cover_image?: string | null;
  min_price_inr?: number | null;
  max_price_inr?: number | null;
  published?: boolean;
  enquiry_only?: boolean;
}
