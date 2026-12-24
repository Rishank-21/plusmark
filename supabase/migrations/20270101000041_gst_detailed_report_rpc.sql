-- =====================================================================
-- Part 41: Detailed GST Report RPC (State-wise, SKU-wise, HSN, B2B, Credit Notes)
--   - Admin-only (`perform public.require_admin()`).
--   - Returns line-item level records (order_items + freight tax line when > 0)
--     plus full billing/shipping state & GSTIN metadata and cancelled/refunded
--     orders separately for Credit Note reconciliation.
--   - Supports server-side date range (IST boundary via timestamptz args).
-- =====================================================================

create or replace function public.report_gst_detailed(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_include_placed boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r record;
  v_seller public.store_settings;
  v_lines jsonb;
  v_credit_notes jsonb;
begin
  perform public.require_admin();
  select * into r from public._rep_range(p_from, p_to);
  select * into v_seller from public.store_settings limit 1;

  with eligible_orders as (
    select
      o.*,
      coalesce(nullif(trim(o.billing_address->>'state'), ''), nullif(trim(o.shipping_address->>'state'), ''), '') as bill_state,
      coalesce(nullif(trim(o.shipping_address->>'state'), ''), nullif(trim(o.billing_address->>'state'), ''), '') as ship_state,
      upper(coalesce(nullif(trim(o.billing_address->>'gstin'), ''), nullif(trim(o.shipping_address->>'gstin'), ''), '')) as buyer_gstin,
      coalesce(
        nullif(trim(o.billing_address->>'businessName'), ''),
        nullif(trim(o.shipping_address->>'businessName'), ''),
        nullif(trim(o.customer_name), ''),
        nullif(trim(o.billing_address->>'recipientName'), ''),
        nullif(trim(o.shipping_address->>'recipientName'), ''),
        'Customer'
      ) as recipient_name,
      coalesce(
        (select sum(i.taxable_inr) from public.order_items i where i.order_id = o.id),
        0
      ) as items_taxable,
      coalesce(
        (select sum(i.gst_inr) from public.order_items i where i.order_id = o.id),
        0
      ) as items_gst
    from public.orders o
    where o.placed_at >= r.f
      and o.placed_at < r.t
      and o.status not in ('cancelled', 'payment_pending', 'payment_failed')
      and (p_include_placed or o.status <> 'placed')
  ),
  item_rows as (
    select
      o.id as order_id,
      o.order_number,
      coalesce(o.invoice_number, o.order_number) as invoice_number,
      (o.invoice_number is not null) as has_official_invoice,
      to_char(coalesce(o.paid_at, o.dispatched_at, o.placed_at) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as invoice_date,
      to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as order_date,
      to_char(coalesce(o.paid_at, o.placed_at) at time zone 'Asia/Kolkata', 'YYYY-MM') as month,
      o.status as order_status,
      o.payment_status,
      o.payment_method,
      o.recipient_name,
      o.email,
      o.phone,
      o.buyer_gstin,
      o.ship_state as place_of_supply_state,
      o.bill_state as billing_state,
      coalesce(nullif(trim(o.shipping_address->>'city'), ''), '') as city,
      coalesce(nullif(trim(o.shipping_address->>'pincode'), ''), '') as pincode,
      i.id::text as line_id,
      coalesce(nullif(trim(i.sku), ''), 'NO-SKU') as sku,
      i.name || case when coalesce(trim(i.variant_label), '') <> '' then ' - ' || trim(i.variant_label) else '' end as item_name,
      coalesce(nullif(trim(i.hsn_code), ''), '') as hsn_code,
      'NOS'::text as uqc,
      false as is_shipping,
      i.quantity,
      coalesce(i.returned_qty, 0) as returned_qty,
      round(coalesce(i.unit_price_inr, 0), 2) as unit_price_inr,
      round(coalesce(i.discount_inr, 0), 2) as discount_inr,
      round(coalesce(i.taxable_inr, 0), 2) as taxable_inr,
      round(coalesce(i.gst_rate, 0), 2) as gst_rate,
      round(coalesce(i.gst_inr, 0), 2) as gst_inr,
      round(coalesce(i.line_total_inr, 0), 2) as line_total_inr,
      round(coalesce(o.total_inr, 0), 2) as invoice_total_inr
    from eligible_orders o
    join public.order_items i on i.order_id = o.id

    union all

    select
      o.id as order_id,
      o.order_number,
      coalesce(o.invoice_number, o.order_number) as invoice_number,
      (o.invoice_number is not null) as has_official_invoice,
      to_char(coalesce(o.paid_at, o.dispatched_at, o.placed_at) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as invoice_date,
      to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as order_date,
      to_char(coalesce(o.paid_at, o.placed_at) at time zone 'Asia/Kolkata', 'YYYY-MM') as month,
      o.status as order_status,
      o.payment_status,
      o.payment_method,
      o.recipient_name,
      o.email,
      o.phone,
      o.buyer_gstin,
      o.ship_state as place_of_supply_state,
      o.bill_state as billing_state,
      coalesce(nullif(trim(o.shipping_address->>'city'), ''), '') as city,
      coalesce(nullif(trim(o.shipping_address->>'pincode'), ''), '') as pincode,
      (o.id::text || ':shipping') as line_id,
      'SHIPPING'::text as sku,
      'Shipping & Handling Charges'::text as item_name,
      '9965'::text as hsn_code,
      'OTH'::text as uqc,
      true as is_shipping,
      1 as quantity,
      0 as returned_qty,
      round(greatest(0, o.taxable_inr - o.items_taxable), 2) as unit_price_inr,
      0::numeric as discount_inr,
      round(o.taxable_inr - o.items_taxable, 2) as taxable_inr,
      round(coalesce(v_seller.shipping_gst_rate, 18), 2) as gst_rate,
      round(o.gst_inr - o.items_gst, 2) as gst_inr,
      round((o.taxable_inr - o.items_taxable) + (o.gst_inr - o.items_gst), 2) as line_total_inr,
      round(coalesce(o.total_inr, 0), 2) as invoice_total_inr
    from eligible_orders o
    where abs(o.taxable_inr - o.items_taxable) > 0.004
       or abs(o.gst_inr - o.items_gst) > 0.004
  )
  select coalesce(
    jsonb_agg(
      to_jsonb(ir)
      order by ir.invoice_date desc, ir.invoice_number desc, ir.is_shipping asc, ir.sku asc
    ),
    '[]'::jsonb
  )
  into v_lines
  from item_rows ir;

  select coalesce(
    jsonb_agg(
      to_jsonb(cn)
      order by cn.note_date desc, cn.invoice_number desc
    ),
    '[]'::jsonb
  )
  into v_credit_notes
  from (
    select
      o.id as order_id,
      o.order_number,
      coalesce(o.invoice_number, o.order_number) as invoice_number,
      to_char(coalesce(o.cancelled_at, o.updated_at, o.placed_at) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as note_date,
      to_char(o.placed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as original_date,
      o.status as order_status,
      o.payment_status,
      coalesce(
        nullif(trim(o.billing_address->>'businessName'), ''),
        nullif(trim(o.customer_name), ''),
        'Customer'
      ) as recipient_name,
      upper(coalesce(nullif(trim(o.billing_address->>'gstin'), ''), nullif(trim(o.shipping_address->>'gstin'), ''), '')) as buyer_gstin,
      coalesce(nullif(trim(o.shipping_address->>'state'), ''), nullif(trim(o.billing_address->>'state'), ''), '') as place_of_supply_state,
      round(coalesce(o.taxable_inr, 0), 2) as taxable_inr,
      round(coalesce(o.cgst_inr, 0), 2) as cgst_inr,
      round(coalesce(o.sgst_inr, 0), 2) as sgst_inr,
      round(coalesce(o.igst_inr, 0), 2) as igst_inr,
      round(coalesce(o.gst_inr, 0), 2) as gst_inr,
      round(coalesce(o.total_inr, 0), 2) as total_inr,
      round(coalesce(o.refunded_inr, 0), 2) as refunded_inr,
      coalesce(
        (select string_agg(distinct nullif(trim(i.sku), ''), ', ') from public.order_items i where i.order_id = o.id),
        ''
      ) as skus
    from public.orders o
    where o.placed_at >= r.f
      and o.placed_at < r.t
      and (
        o.status in ('cancelled', 'refunded', 'refund_processing', 'return_requested')
        or coalesce(o.refunded_inr, 0) > 0
      )
  ) cn;

  return jsonb_build_object(
    'seller', jsonb_build_object(
      'name', coalesce(v_seller.seller_name, 'Plusmark'),
      'gstin', coalesce(v_seller.seller_gstin, ''),
      'state', coalesce(v_seller.seller_state, 'Gujarat'),
      'address', coalesce(v_seller.seller_address, ''),
      'shipping_gst_rate', coalesce(v_seller.shipping_gst_rate, 18)
    ),
    'period', jsonb_build_object(
      'from', r.f,
      'to', r.t
    ),
    'lines', v_lines,
    'credit_notes', v_credit_notes
  );
end $$;

revoke all on function public.report_gst_detailed(timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.report_gst_detailed(timestamptz, timestamptz, boolean) to authenticated;
