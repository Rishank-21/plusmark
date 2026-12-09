export interface AgentPropertySchema {
  type: "string" | "number" | "integer" | "boolean" | "array" | "object";
  description?: string;
  enum?: string[];
  items?: AgentPropertySchema;
  properties?: Record<string, AgentPropertySchema>;
  required?: string[];
}

export interface AgentToolDeclaration {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, AgentPropertySchema>;
    required?: string[];
  };
}

export const ADMIN_AGENT_TOOLS: AgentToolDeclaration[] = [
  {
    name: "list_products",
    description:
      "Search or list Plusmark products from the catalogue database. Filter by text query, categoryId, seriesId, published status, or products flagged needsData.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional search string matching product name or slug." },
        categoryId: { type: "string", description: "Optional category ID filter (e.g. 'white-boards')." },
        seriesId: { type: "string", description: "Optional collection/series ID filter." },
        publishedOnly: { type: "boolean", description: "If true, only published products; if false, drafts only." },
        needsDataOnly: { type: "boolean", description: "If true, list only products marked needs_data = true." },
        limit: { type: "integer", description: "Max rows to return (default 40, max 150)." }
      }
    }
  },
  {
    name: "get_product",
    description:
      "Get complete details of one product including basic fields, specs, variants/prices, comparison attributes (compare_curation), and linked similar / more-like-this products.",
    parameters: {
      type: "object",
      properties: {
        productRef: {
          type: "string",
          description: "Product UUID, exact slug, or partial product name."
        }
      },
      required: ["productRef"]
    }
  },
  {
    name: "upsert_product_details",
    description:
      "Create a new product OR update an existing product's basic details, specs, flags, GST/HSN, category/series, marketplace URLs/prices, and variant prices/stock/discounts. When editing an existing product, provide productRef and only fields to update.",
    parameters: {
      type: "object",
      properties: {
        productRef: {
          type: "string",
          description: "Existing product UUID, slug, or name when updating. Omit to create a new product."
        },
        name: { type: "string", description: "Product display title." },
        slug: { type: "string", description: "URL slug (lowercase letters, digits, hyphens)." },
        category_id: { type: "string", description: "Primary category ID (required when creating new)." },
        series_id: { type: "string", description: "Collection or series ID (empty string clears)." },
        subcategory_ids: {
          type: "array",
          items: { type: "string" },
          description: "Subcategory IDs inside the category."
        },
        surface: { type: "string", description: "Surface label (e.g. 'High Pressure Laminate', 'Porcelain Ceramic Steel')." },
        frame: { type: "string", description: "Frame spec (e.g. 'Heavy Duty Satin Anodised Aluminium')." },
        corners: { type: "string", description: "Corners spec (e.g. 'Dual-Tone ABS Safety Corners')." },
        magnetic: { type: "boolean", description: "Whether surface is magnetic." },
        double_sided: { type: "boolean", description: "Whether product is double-sided." },
        board_type: {
          type: "string",
          enum: ["non-magnetic", "magnetic", "ceramic", "n/a"],
          description: "Board construction classification."
        },
        surface_kind: {
          type: "string",
          enum: ["marker", "chalk", "pin-up", "other"],
          description: "Primary writing/use surface type."
        },
        blurb: { type: "string", description: "Concise 1-line summary shown under product title." },
        description: { type: "string", description: "Detailed product description paragraphs separated by blank lines." },
        specs: {
          type: "array",
          description: "Key-value technical specification rows.",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              value: { type: "string" }
            },
            required: ["label", "value"]
          }
        },
        tags: { type: "array", items: { type: "string" }, description: "Search tags." },
        gst_rate: { type: "number", description: "GST percentage (typically 18 or 12)." },
        hsn_code: { type: "string", description: "GST HSN code (e.g. '96100000')." },
        minimum_order_quantity: { type: "integer", description: "Minimum order qty." },
        bulk_suggestion_quantity: { type: "integer", description: "Suggested bulk order threshold." },
        enquiry_only: { type: "boolean", description: "Hide cart checkout and route to quote/enquiry." },
        needs_data: { type: "boolean", description: "Mark whether product data is incomplete." },
        published: { type: "boolean", description: "Publish on storefront." },
        featured: { type: "boolean", description: "Feature on storefront." },
        amazon_url: { type: "string", description: "Amazon India HTTPS link." },
        amazon_price_inr: { type: "number", description: "Amazon price in INR." },
        flipkart_url: { type: "string", description: "Flipkart HTTPS link." },
        flipkart_price_inr: { type: "number", description: "Flipkart price in INR." },
        seo_title: { type: "string", description: "Custom Google Search SEO Title (45-62 chars ending with '| Plusmark')." },
        seo_description: { type: "string", description: "Custom Google Search Meta Description (130-160 chars)." },
        google_product_category: { type: "string", description: "Google Merchant Center product taxonomy string." },
        gtin: { type: "string", description: "Optional EAN/UPC/GTIN barcode." },
        discount_percent_all: {
          type: "number",
          description: "Optional 0-80% discount to apply across all existing variants (derives from MRP/current price)."
        },
        variant_updates: {
          type: "array",
          description: "Update specific variants by SKU or title, or append a new variant if SKU does not exist.",
          items: {
            type: "object",
            properties: {
              sku: { type: "string", description: "Existing or new variant SKU." },
              title: { type: "string", description: "Size/option label (e.g. '3 × 4 ft')." },
              price_inr: { type: "number", description: "Selling price in INR (excluding GST if applicable)." },
              compare_at_inr: { type: "number", description: "Optional MRP in INR." },
              stock: { type: "integer", description: "Available stock qty." },
              available: { type: "boolean", description: "Variant purchasable status." }
            },
            required: ["sku"]
          }
        }
      }
    }
  },
  {
    name: "set_product_relations",
    description:
      "Set 'Compare with similar products' (kind compare), 'More Like This / You May Also Like' (kind also_bought), and/or 'Frequently Bought Together' (kind bought_together) for a target product. Accepts slugs, UUIDs, or product names and resolves them automatically.",
    parameters: {
      type: "object",
      properties: {
        productRef: { type: "string", description: "Target product UUID, slug, or name." },
        compareRefs: {
          type: "array",
          items: { type: "string" },
          description: "Up to 3 (max 12) product names, slugs, or IDs for the Compare with Similar table."
        },
        moreLikeThisRefs: {
          type: "array",
          items: { type: "string" },
          description: "Up to 12 product names, slugs, or IDs for the More Like This / You May Also Like strip."
        },
        boughtTogetherRefs: {
          type: "array",
          items: { type: "string" },
          description: "Up to 12 product names, slugs, or IDs for the Frequently Bought Together checklist bundle."
        },
        mode: {
          type: "string",
          enum: ["replace", "add", "remove"],
          description: "Whether to replace existing picks (default), add to them, or remove specified peers."
        }
      },
      required: ["productRef"]
    }
  },
  {
    name: "set_comparison_attributes",
    description:
      "Set PDP comparison table attributes for a product: bestFor line, usageLevel ('light' | 'regular' | 'daily-intensive'), lockable ('yes' | 'no' | 'auto'), custom comparison rows (e.g. Warranty, Mounting, Core), and optionally core product comparison fields (surface, frame, corners, magnetic, double_sided, specs).",
    parameters: {
      type: "object",
      properties: {
        productRef: { type: "string", description: "Target product UUID, slug, or name." },
        bestFor: { type: "string", description: "Short 'Best for' comparison line (e.g. 'Daily classrooms and boardrooms'). Pass empty string to clear." },
        usageLevel: {
          type: "string",
          enum: ["light", "regular", "daily-intensive", "auto"],
          description: "Usage intensity badge in comparison table ('auto' inherits from series)."
        },
        lockable: {
          type: "string",
          enum: ["yes", "no", "auto"],
          description: "Whether board/cabinet has a lock ('auto' checks specs)."
        },
        customAttributes: {
          type: "array",
          description: "Custom key-value comparison rows displayed in the 'Compare with similar' table.",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              value: { type: "string" }
            },
            required: ["label", "value"]
          }
        },
        mergeCustomAttributes: {
          type: "boolean",
          description: "If true, merge customAttributes into existing ones instead of replacing (default true)."
        },
        hiddenRows: {
          type: "array",
          items: { type: "string" },
          description: "Default comparison row keys to hide/remove (e.g. 'series', 'corners', 'custom-size', 'sizes', 'double-sided', 'usage-level')."
        },
        showRows: {
          type: "array",
          items: { type: "string" },
          description: "Previously hidden default comparison row keys to restore."
        },
        rowOverrides: {
          type: "array",
          description: "Override any built-in comparison row label or cell value (e.g. key 'frame', label 'Frame Type', value 'Heavy Anodized').",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              label: { type: "string" },
              value: { type: "string" }
            },
            required: ["key"]
          }
        },
        surface: { type: "string", description: "Optional surface comparison attribute on product." },
        frame: { type: "string", description: "Optional frame comparison attribute on product." },
        corners: { type: "string", description: "Optional corners comparison attribute on product." },
        magnetic: { type: "boolean", description: "Optional magnetic attribute on product." },
        double_sided: { type: "boolean", description: "Optional double-sided attribute on product." }
      },
      required: ["productRef"]
    }
  },
  {
    name: "fetch_marketplace_price",
    description:
      "Fetch live Amazon India and/or Flipkart INR prices from HTTPS product links and optionally persist them to a product.",
    parameters: {
      type: "object",
      properties: {
        productRef: { type: "string", description: "Optional product slug, UUID, or name to save fetched prices onto." },
        amazonUrl: { type: "string", description: "Amazon India URL." },
        flipkartUrl: { type: "string", description: "Flipkart URL." },
        persist: { type: "boolean", description: "Save fetched links & prices to the product if productRef is set (default true)." }
      }
    }
  },
  {
    name: "bulk_product_action",
    description:
      "Publish, unpublish, feature, unfeature, restore from trash, clear needs_data flag, or soft-delete products. Deleting requires confirmDestructive=true.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["publish", "unpublish", "feature", "unfeature", "clear_needs_data", "restore", "delete"],
          description: "Operation to perform across matching products."
        },
        productRefs: {
          type: "array",
          items: { type: "string" },
          description: "List of product IDs, slugs, or names."
        },
        confirmDestructive: {
          type: "boolean",
          description: "Must be true after explicit user confirmation when action is 'delete'."
        }
      },
      required: ["action", "productRefs"]
    }
  },
  {
    name: "list_store_setup",
    description:
      "Inspect categories, collections & series (including member product counts), header navigation links, theme preset, hero slides, store tax/shipping settings, couriers, and coupons.",
    parameters: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["all", "categories", "collections", "navigation", "settings", "coupons", "hero_and_theme"],
          description: "Which setup area to read (default 'all')."
        }
      }
    }
  },
  {
    name: "manage_category",
    description: "Create, update, or delete a category/subcategory. Deleting requires confirmDestructive=true.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["upsert", "delete"] },
        id: { type: "string", description: "Slug ID of category (e.g. 'white-boards')." },
        name: { type: "string", description: "Display name." },
        parent_id: { type: "string", description: "Optional parent category ID for a subcategory; empty clears." },
        description: { type: "string" },
        subject: { type: "string" },
        image: { type: "string" },
        sort_order: { type: "integer" },
        default_gst_rate: { type: "number" },
        active: { type: "boolean" },
        confirmDestructive: { type: "boolean", description: "Required true to delete a category." }
      },
      required: ["action", "id"]
    }
  },
  {
    name: "manage_collection_series",
    description:
      "Create or update a collection or series (can switch kind between 'collection' and 'series', edit blurb/rank/image/active, and optionally assign member products).",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "Slug ID (e.g. 'metallic-premium'). Generated from name if creating new without id." },
        name: { type: "string", description: "Collection or series title." },
        kind: { type: "string", enum: ["collection", "series"], description: "Whether presented as Collection or Series." },
        rank: { type: "integer", description: "Display sort order." },
        blurb: { type: "string" },
        image: { type: "string" },
        surface: { type: "string" },
        frame: { type: "string" },
        corners: { type: "string" },
        active: { type: "boolean" },
        assignProductRefs: {
          type: "array",
          items: { type: "string" },
          description: "Optional complete list of product IDs/slugs/names to belong to this collection/series."
        }
      },
      required: ["name"]
    }
  },
  {
    name: "manage_header_navigation",
    description:
      "Update the storefront top header navigation strip: add/update/remove a strip item pointing to a category, collection/series, or product mega-menu, or replace/reorder the strip.",
    parameters: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Ordered top-level header strip items.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              kind: { type: "string", enum: ["shop", "category", "collection", "product", "link"] },
              targetId: { type: "string", description: "Category ID, collection/series ID, or product slug." },
              href: { type: "string", description: "Target path (derived automatically from targetId if omitted)." },
              featuredSlugs: {
                type: "array",
                items: { type: "string" },
                description: "Featured product slugs shown inside the header dropdown."
              },
              visible: { type: "boolean" }
            },
            required: ["label", "kind"]
          }
        }
      },
      required: ["items"]
    }
  },
  {
    name: "list_orders",
    description:
      "List or search orders in Plusmark Admin. Filter by status, attention flag, or search query (order number, customer name, email, phone).",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Order number, email, phone, or customer name." },
        status: {
          type: "string",
          enum: [
            "placed",
            "payment_pending",
            "payment_failed",
            "confirmed",
            "ready_to_pack",
            "packed",
            "ready_to_dispatch",
            "processing",
            "dispatched",
            "delivered",
            "cancelled",
            "return_requested",
            "refund_processing",
            "refunded"
          ]
        },
        attentionOnly: { type: "boolean", description: "Show orders flagged as needing admin attention." },
        limit: { type: "integer", description: "Max orders to return (default 25, max 100)." }
      }
    }
  },
  {
    name: "get_order",
    description:
      "Fetch full order details including items, GST/totals, shipping address, payments, shipments, refunds, return requests, and admin notes.",
    parameters: {
      type: "object",
      properties: {
        orderRef: { type: "string", description: "Order UUID or order number (e.g. 'PM-2026-0001')." }
      },
      required: ["orderRef"]
    }
  },
  {
    name: "manage_order",
    description:
      "Perform any order management action: update status, save notes, resolve attention flag, add/update shipment, record offline payment, issue/mark refund, or decide a return request. Cancelling orders, issuing/marking refunds, deleting shipments, and approving return refunds require confirmDestructive=true.",
    parameters: {
      type: "object",
      properties: {
        orderRef: { type: "string", description: "Order UUID or order number." },
        action: {
          type: "string",
          enum: [
            "update_status",
            "set_notes",
            "resolve_attention",
            "set_shipment",
            "delete_shipment",
            "record_payment",
            "create_refund",
            "mark_refund_done",
            "decide_return"
          ]
        },
        status: { type: "string", description: "Target status for update_status." },
        note: { type: "string", description: "Status change note, return decision note, or shipment note." },
        notify: { type: "boolean", description: "Notify customer by email on status update (default true)." },
        admin_notes: { type: "string", description: "Internal admin notes text for set_notes." },
        shipment_id: { type: "string", description: "Shipment UUID when updating or deleting." },
        carrier_id: { type: "string", description: "Courier ID for set_shipment." },
        tracking_number: { type: "string" },
        tracking_url: { type: "string" },
        amount_inr: { type: "number", description: "Amount for record_payment or create_refund." },
        method: { type: "string", enum: ["upi", "neft", "bank_transfer", "cash", "cheque", "card", "other"], description: "Payment method for record_payment." },
        reference: { type: "string", description: "UTR / payment / refund reference." },
        reason: { type: "string", description: "Refund reason." },
        refund_id: { type: "string", description: "Refund UUID for mark_refund_done." },
        return_id: { type: "string", description: "Return UUID for decide_return." },
        return_action: { type: "string", enum: ["approve", "reject", "refund"] },
        confirmDestructive: {
          type: "boolean",
          description: "Required true before cancelling an order, issuing/marking refunds, or deleting shipments."
        }
      },
      required: ["orderRef", "action"]
    }
  },
  {
    name: "list_customers",
    description: "Search or list customer accounts, order counts, spend, and block status.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name, email, or phone." },
        limit: { type: "integer", description: "Default 30, max 100." }
      }
    }
  },
  {
    name: "manage_customer",
    description: "Block or unblock a customer from placing orders and posting reviews. Requires confirmDestructive=true.",
    parameters: {
      type: "object",
      properties: {
        userRef: { type: "string", description: "Customer UUID or email address." },
        blocked: { type: "boolean" },
        confirmDestructive: { type: "boolean" }
      },
      required: ["userRef", "blocked"]
    }
  },
  {
    name: "list_inventory",
    description: "Inspect SKU inventory levels, stock thresholds, and filter for low/out-of-stock variants.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "SKU, product name, or variant title." },
        lowOnly: { type: "boolean", description: "If true, return only tracked variants at or below low_stock_threshold." },
        limit: { type: "integer", description: "Default 50, max 200." }
      }
    }
  },
  {
    name: "adjust_inventory",
    description: "Set exact stock or adjust stock delta for a variant SKU or variant UUID.",
    parameters: {
      type: "object",
      properties: {
        variantSkuOrId: { type: "string", description: "Variant SKU (preferred) or variant UUID." },
        mode: { type: "string", enum: ["set", "delta"] },
        quantity: { type: "integer", description: "New stock value for 'set', or positive/negative change for 'delta'." },
        reason: { type: "string", enum: ["correction", "purchase", "return", "damaged", "order"], description: "Inventory movement reason." }
      },
      required: ["variantSkuOrId", "mode", "quantity"]
    }
  },
  {
    name: "manage_coupons",
    description: "List coupons, create or update a coupon code, or toggle active status.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "upsert", "toggle"] },
        id: { type: "string", description: "Existing coupon UUID for toggle/update." },
        code: { type: "string", description: "Uppercase coupon code (3-24 chars of A-Z, 0-9, -, _)." },
        description: { type: "string" },
        kind: { type: "string", enum: ["percent", "flat", "free_shipping"] },
        value: { type: "number" },
        max_discount_inr: { type: "number" },
        min_order_inr: { type: "number" },
        starts_at: { type: "string", description: "ISO datetime string." },
        ends_at: { type: "string", description: "ISO datetime string." },
        usage_limit: { type: "integer" },
        per_user_limit: { type: "integer" },
        audience: { type: "string", enum: ["all", "specific", "new_customers"] },
        category_ids: { type: "array", items: { type: "string" } },
        emails: { type: "array", items: { type: "string" }, description: "Allowed recipient emails if audience='specific'." },
        active: { type: "boolean" }
      },
      required: ["action"]
    }
  },
  {
    name: "manage_reviews",
    description: "List product reviews (pending, published, rejected, all) or publish/reject a specific review.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "moderate"] },
        statusFilter: { type: "string", enum: ["pending", "published", "rejected", "all"] },
        reviewId: { type: "string", description: "Review UUID for moderate." },
        decision: { type: "string", enum: ["published", "rejected"] },
        note: { type: "string" },
        limit: { type: "integer" }
      },
      required: ["action"]
    }
  },
  {
    name: "manage_storefront_and_settings",
    description:
      "Update storefront theme preset, hero headline/subheadline, store settings (business info, flat shipping, free shipping over, COD, return window, low stock threshold), add/delete shipping zone or carrier, or retry a failed outbox email.",
    parameters: {
      type: "object",
      properties: {
        themePresetId: { type: "string", description: "Storefront palette preset ID (e.g. 'ivory-slate', 'aurora-indigo', 'atelier-linen')." },
        seller_name: { type: "string" },
        seller_gstin: { type: "string" },
        seller_phone: { type: "string" },
        seller_email: { type: "string" },
        shipping_flat_inr: { type: "number" },
        free_shipping_over_inr: { type: "number" },
        cod_enabled: { type: "boolean" },
        cod_fee_inr: { type: "number" },
        return_window_days: { type: "integer" },
        low_stock_default: { type: "integer" },
        shippingZoneState: { type: "string", description: "State name for zone update." },
        shippingZoneFeeInr: { type: "number" },
        shippingZoneMinDays: { type: "integer" },
        shippingZoneMaxDays: { type: "integer" },
        deleteShippingZoneState: { type: "string" },
        carrierId: { type: "string" },
        carrierName: { type: "string" },
        carrierTrackingTemplate: { type: "string" },
        carrierActive: { type: "boolean" },
        retryEmailId: { type: "string", description: "Email outbox UUID to retry sending." },
        heroHeadline: { type: "string", description: "Update primary hero slide headline." },
        heroSubheadline: { type: "string", description: "Update primary hero slide subheadline." }
      }
    }
  },
  {
    name: "run_report",
    description:
      "Run any Plusmark Admin analytics or GST/business report and receive full data rows + summary + CSV download in UI.",
    parameters: {
      type: "object",
      properties: {
        report: {
          type: "string",
          enum: [
            "dashboard",
            "sales_day",
            "sales_week",
            "sales_month",
            "gst",
            "top",
            "category",
            "options",
            "payments",
            "inventory",
            "inventory_low",
            "customers",
            "coupons",
            "returns",
            "geo",
            "fulfilment",
            "time",
            "cohorts"
          ],
          description: "Which report to run."
        },
        fromDate: { type: "string", description: "Start date YYYY-MM-DD (IST). Defaults to 30 days ago." },
        toDate: { type: "string", description: "End date YYYY-MM-DD (IST). Defaults to today." },
        limit: { type: "integer", description: "Used for top products report (default 50)." },
        months: { type: "integer", description: "Used for cohorts report (default 12)." }
      },
      required: ["report"]
    }
  },
  {
    name: "optimize_product_seo",
    description:
      "Save or suggest custom Google SEO Title, Meta Description, Search Keywords/Tags, Google Merchant Category, and GTIN for a specific product (uses AI-provided fields or generates smart defaults when omitted).",
    parameters: {
      type: "object",
      properties: {
        productRef: { type: "string", description: "Product UUID, slug, or exact name." },
        seoTitle: { type: "string", description: "45-62 char Google search title ending with '| Plusmark'." },
        seoDescription: { type: "string", description: "125-160 char meta description with benefit + delivery/GST note." },
        keywords: { type: "array", items: { type: "string" }, description: "8-12 targeted Indian search keywords." },
        googleProductCategory: { type: "string", description: "Google Merchant taxonomy path." },
        gtin: { type: "string", description: "Optional barcode." },
        autoFillIfMissing: { type: "boolean", description: "Auto-generate strong Plusmark domain SEO fields if inputs omitted (default true)." }
      },
      required: ["productRef"]
    }
  },
  {
    name: "audit_catalog_seo",
    description:
      "Audit SEO & Google Merchant readiness scores across active Plusmark products and return products needing SEO optimization.",
    parameters: {
      type: "object",
      properties: {
        onlyLowScore: { type: "boolean", description: "When true, only show products scoring below 80/100." },
        limit: { type: "integer", description: "Max rows to return (default 50)." }
      }
    }
  }
];
