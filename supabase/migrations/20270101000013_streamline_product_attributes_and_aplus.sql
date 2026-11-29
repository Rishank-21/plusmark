-- =====================================================================
-- Part 13: remove unused bloated product attributes & add A+ story media
-- =====================================================================

-- 1. Allow 'a_plus' in product_media.source and index by (product_id, source, sort_order)
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.product_media'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%source%'
  loop
    execute format('alter table public.product_media drop constraint %I', c_name);
  end loop;
end $$;

alter table public.product_media
  add constraint product_media_source_check
  check (source in ('product', 'video-poster', 'industry', 'a_plus'));

create index if not exists product_media_product_source_idx
  on public.product_media (product_id, source, sort_order);

-- 2. Drop dependent listing view before removing unused product columns
drop view if exists public.product_listing;

alter table public.products
  drop column if exists usage,
  drop column if exists features,
  drop column if exists attributes,
  drop column if exists customisation;

-- 3. Recreate product_listing excluding A+ story panels from product cover_image
create view public.product_listing with (security_invoker = true) as
select
  p.*,
  (select min(v.price_inr) from public.product_variants v
     where v.product_id = p.id and v.available and v.price_mode = 'fixed') as min_price_inr,
  (select max(v.price_inr) from public.product_variants v
     where v.product_id = p.id and v.available and v.price_mode = 'fixed') as max_price_inr,
  exists (select 1 from public.product_variants v
     where v.product_id = p.id and v.available
       and (not v.track_inventory or v.stock > 0 or v.allow_backorder)) as in_stock,
  (select m.public_id from public.product_media m
     where m.product_id = p.id and m.source <> 'a_plus'
     order by m.sort_order, m.id limit 1) as cover_image
from public.products p
where p.deleted_at is null;

grant select on public.product_listing to anon, authenticated;

-- 4. Update admin_upsert_product to match streamlined public.products columns
create or replace function public.admin_upsert_product(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_row public.products;
  v_merged jsonb;
  rec public.products;
  m jsonb; opt jsonb; val jsonb; var jsonb;
  v_opt_id uuid;
  v_names text[];
  v_keep uuid[] := '{}';
  v_vid uuid;
  v_existing public.product_variants;
  v_n int := 0;
  v_title text;
  v_sku text;
  v_stock int;
  v_opts jsonb;
begin
  perform public.require_admin();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'product payload required'; end if;

  v_id := nullif(p->>'id', '')::uuid;
  if v_id is null then
    if coalesce(p->>'slug','') = '' or coalesce(p->>'name','') = '' or coalesce(p->>'category_id','') = '' then
      raise exception 'slug, name and category_id are required for a new product';
    end if;
    insert into public.products (slug, name, category_id) values (p->>'slug', p->>'name', p->>'category_id')
    returning id into v_id;
  end if;

  select * into v_row from public.products where id = v_id for update;
  if not found then raise exception 'product not found'; end if;

  v_merged := to_jsonb(v_row) || (p - 'media' - 'options' - 'variants' - 'id' - 'search' - 'created_at' - 'updated_at');
  rec := jsonb_populate_record(null::public.products, v_merged);
  update public.products set
    slug = rec.slug, name = rec.name, brand = rec.brand, category_id = rec.category_id, series_id = rec.series_id,
    subcategory_ids = coalesce(rec.subcategory_ids, '{}'), surface = rec.surface, frame = rec.frame, corners = rec.corners,
    magnetic = coalesce(rec.magnetic, false), double_sided = coalesce(rec.double_sided, false),
    board_type = coalesce(rec.board_type, 'n/a'), surface_kind = coalesce(rec.surface_kind, 'other'),
    blurb = rec.blurb, description = rec.description,
    specs = coalesce(rec.specs, '[]'),
    video_id = rec.video_id, tags = coalesce(rec.tags, '{}'),
    price_mode = rec.price_mode, gst_rate = rec.gst_rate, hsn_code = rec.hsn_code,
    minimum_order_quantity = rec.minimum_order_quantity, bulk_suggestion_quantity = rec.bulk_suggestion_quantity,
    enquiry_only = rec.enquiry_only, needs_data = rec.needs_data, published = rec.published,
    featured = rec.featured, sort_order = rec.sort_order, deleted_at = rec.deleted_at
  where id = v_id;

  if p ? 'media' then
    delete from public.product_media where product_id = v_id;
    v_n := 0;
    for m in select * from jsonb_array_elements(coalesce(p->'media', '[]')) loop
      insert into public.product_media (product_id, public_id, alt, width, height, source, sort_order)
      values (v_id, m->>'public_id', m->>'alt', nullif(m->>'width','')::int, nullif(m->>'height','')::int,
              coalesce(nullif(m->>'source', ''), 'product'), v_n);
      v_n := v_n + 1;
    end loop;
  end if;

  if p ? 'options' then
    delete from public.product_options where product_id = v_id;
    v_n := 0;
    for opt in select * from jsonb_array_elements(coalesce(p->'options', '[]')) loop
      insert into public.product_options (product_id, name, kind, sort_order)
      values (v_id, trim(opt->>'name'), coalesce(opt->>'kind', 'custom'), v_n) returning id into v_opt_id;
      v_n := v_n + 1;
      for val in select * from jsonb_array_elements(coalesce(opt->'values', '[]')) loop
        insert into public.product_option_values (option_id, value, swatch_hex, width_cm, height_cm, sort_order)
        values (v_opt_id,
                trim(case when jsonb_typeof(val) = 'string' then val #>> '{}' else val->>'value' end),
                case when jsonb_typeof(val) = 'object' then nullif(val->>'swatch_hex','') end,
                case when jsonb_typeof(val) = 'object' then nullif(val->>'width_cm','')::numeric end,
                case when jsonb_typeof(val) = 'object' then nullif(val->>'height_cm','')::numeric end,
                (select count(*) from public.product_option_values where option_id = v_opt_id));
      end loop;
    end loop;
  end if;

  if p ? 'variants' then
    select coalesce(array_agg(name), '{}') into v_names from public.product_options where product_id = v_id;
    v_n := 0;
    for var in select * from jsonb_array_elements(coalesce(p->'variants', '[]')) loop
      v_n := v_n + 1;
      v_opts := coalesce(var->'options', '{}'::jsonb);
      if cardinality(v_names) > 0 then
        if (select array_agg(k order by k) from jsonb_object_keys(v_opts) k) is distinct from
           (select array_agg(n order by n) from unnest(v_names) n) then
          raise exception 'variant % must set exactly these options: %', v_n, array_to_string(v_names, ', ');
        end if;
        if exists (
          select 1 from jsonb_each_text(v_opts) kv
           where not exists (select 1 from public.product_options po join public.product_option_values pv on pv.option_id = po.id
                              where po.product_id = v_id and po.name = kv.key and pv.value = kv.value)) then
          raise exception 'variant % uses an option value that is not defined', v_n;
        end if;
      end if;
      v_title := coalesce(nullif(var->>'title',''),
        (select string_agg(value, ' / ' order by key) from jsonb_each_text(v_opts)), 'Default');
      v_sku := nullif(trim(var->>'sku'), '');
      v_vid := nullif(var->>'id','')::uuid;
      if v_vid is null and v_sku is not null then
        select id into v_vid from public.product_variants where sku = v_sku and product_id = v_id;
      end if;
      if v_vid is null then
        v_sku := coalesce(v_sku, upper(replace(v_row.slug, '-', '')) || '-' || lpad(v_n::text, 3, '0'));
        insert into public.product_variants (
          product_id, sku, title, options, price_mode, price_inr, compare_at_inr, stock, track_inventory,
          allow_backorder, low_stock_threshold, available, lead_time_days, pack_qty, weight_g, barcode, image_public_id, sort_order)
        values (v_id, v_sku, v_title, v_opts, coalesce(var->>'price_mode','fixed'),
          nullif(var->>'price_inr','')::numeric, nullif(var->>'compare_at_inr','')::numeric,
          coalesce(nullif(var->>'stock','')::int, 0), coalesce((var->>'track_inventory')::boolean, true),
          coalesce((var->>'allow_backorder')::boolean, false), nullif(var->>'low_stock_threshold','')::int,
          coalesce((var->>'available')::boolean, true), nullif(var->>'lead_time_days','')::int,
          coalesce(nullif(var->>'pack_qty','')::int, 1), nullif(var->>'weight_g','')::int, nullif(var->>'barcode',''),
          nullif(var->>'image_public_id',''), v_n)
        returning id, stock into v_vid, v_stock;
        if v_stock <> 0 then
          insert into public.inventory_movements (variant_id, delta, stock_after, reason, note, created_by)
          values (v_vid, v_stock, v_stock, 'initial', 'Created with product', auth.uid());
        end if;
      else
        select * into v_existing from public.product_variants where id = v_vid and product_id = v_id;
        if not found then raise exception 'variant % does not belong to this product', v_n; end if;
        update public.product_variants set
          sku = coalesce(v_sku, sku), title = v_title, options = v_opts,
          price_mode = coalesce(var->>'price_mode', price_mode),
          price_inr = case when var ? 'price_inr' then nullif(var->>'price_inr','')::numeric else price_inr end,
          compare_at_inr = case when var ? 'compare_at_inr' then nullif(var->>'compare_at_inr','')::numeric else compare_at_inr end,
          track_inventory = coalesce((var->>'track_inventory')::boolean, track_inventory),
          allow_backorder = coalesce((var->>'allow_backorder')::boolean, allow_backorder),
          low_stock_threshold = case when var ? 'low_stock_threshold' then nullif(var->>'low_stock_threshold','')::int else low_stock_threshold end,
          available = coalesce((var->>'available')::boolean, available),
          lead_time_days = case when var ? 'lead_time_days' then nullif(var->>'lead_time_days','')::int else lead_time_days end,
          pack_qty = coalesce(nullif(var->>'pack_qty','')::int, pack_qty),
          weight_g = case when var ? 'weight_g' then nullif(var->>'weight_g','')::int else weight_g end,
          barcode = case when var ? 'barcode' then nullif(var->>'barcode','') else barcode end,
          image_public_id = case when var ? 'image_public_id' then nullif(var->>'image_public_id','') else image_public_id end,
          sort_order = v_n
        where id = v_vid;
        if var ? 'stock' and nullif(var->>'stock','')::int is distinct from v_existing.stock then
          v_stock := nullif(var->>'stock','')::int;
          update public.product_variants set stock = v_stock where id = v_vid;
          insert into public.inventory_movements (variant_id, delta, stock_after, reason, note, created_by)
          values (v_vid, v_stock - v_existing.stock, v_stock, 'manual_adjust', 'Edited on product form', auth.uid());
        end if;
      end if;
      if var ? 'cost_inr' then
        if nullif(var->>'cost_inr','') is null then delete from public.variant_costs where variant_id = v_vid;
        else insert into public.variant_costs (variant_id, cost_inr) values (v_vid, (var->>'cost_inr')::numeric)
             on conflict (variant_id) do update set cost_inr = excluded.cost_inr; end if;
      end if;
      v_keep := v_keep || v_vid;
    end loop;

    delete from public.product_variants pv
     where pv.product_id = v_id and pv.id <> all (v_keep)
       and not exists (select 1 from public.order_items oi where oi.variant_id = pv.id);
    update public.product_variants set available = false
     where product_id = v_id and id <> all (v_keep);
  end if;

  if (select published from public.products where id = v_id) and not exists (
        select 1 from public.product_variants where product_id = v_id and available) then
    raise exception 'a published product needs at least one available variant';
  end if;
  return v_id;
end $$;

revoke execute on function public.admin_upsert_product(jsonb) from public, anon;
grant execute on function public.admin_upsert_product(jsonb) to authenticated, service_role;

-- 5. Exclude 'a_plus' media when picking cart/order thumbnail inside compute_cart
create or replace function public.compute_cart(
  p_items jsonb, p_coupon text, p_state text, p_user uuid, p_email text,
  p_payment_method text default 'razorpay')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.store_settings;
  c public.coupons;
  r record;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_eligible boolean;
  v_sub numeric := 0;
  v_elig_sub numeric := 0;
  v_disc numeric := 0;
  v_alloc numeric;
  v_alloc_left numeric;
  v_last_idx int;
  v_idx int;
  v_a numeric;
  v_split record;
  v_ship numeric := 0;
  v_cod numeric := 0;
  v_ship_split record;
  v_cod_split record;
  v_taxable numeric := 0;
  v_gst numeric := 0;
  v_total numeric := 0;
  v_cgst numeric := 0;
  v_sgst numeric := 0;
  v_igst numeric := 0;
  v_coupon jsonb := null;
  v_coupon_msg text;
  v_free_ship boolean := false;
  v_n int := 0;
  v_used int;
  v_inclusive boolean;
  v_breakup jsonb;
begin
  select * into s from public.store_settings;
  v_inclusive := s.price_includes_gst;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty_cart', 'message', 'Cart is empty');
  end if;
  if jsonb_array_length(p_items) > 100 then
    return jsonb_build_object('ok', false, 'error', 'too_many_lines', 'message', 'Too many lines');
  end if;

  if coalesce(trim(p_coupon), '') <> '' then
    select * into c from public.coupons where upper(code) = upper(trim(p_coupon));
    if not found or not c.active then v_coupon_msg := 'This code is not valid';
    elsif c.starts_at > now() then v_coupon_msg := 'This code is not active yet';
    elsif c.ends_at is not null and c.ends_at < now() then v_coupon_msg := 'This code has expired';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then
      v_coupon_msg := 'This code has been fully redeemed';
    elsif c.audience = 'specific' and not exists (
        select 1 from public.coupon_recipients cr where cr.coupon_id = c.id
          and ((p_user is not null and cr.user_id = p_user)
            or (coalesce(p_email,'') <> '' and lower(cr.email) = lower(p_email)))) then
      v_coupon_msg := 'This code is not available for your account';
    elsif c.audience = 'new_customers' and exists (
        select 1 from public.orders o
         where o.status not in ('cancelled','payment_pending','payment_failed','placed')
           and ((p_user is not null and o.user_id = p_user)
             or (coalesce(p_email,'') <> '' and lower(o.email) = lower(p_email)))) then
      v_coupon_msg := 'This code is only for first orders';
    elsif c.per_user_limit is not null and (p_user is not null or coalesce(p_email,'') <> '') then
      select count(*) into v_used from public.coupon_redemptions cr
       where cr.coupon_id = c.id and not cr.voided
         and ((p_user is not null and cr.user_id = p_user)
           or (p_user is null and lower(cr.email) = lower(p_email)));
      if v_used >= c.per_user_limit then v_coupon_msg := 'You have already used this code'; end if;
    end if;
    if v_coupon_msg is not null then c := null; end if;
  end if;

  for r in
    select coalesce(nullif(e->>'variant_id','')::uuid,
                    (select pv.id from public.product_variants pv where pv.external_ref = e->>'ref'),
                    (select pv.id from public.product_variants pv where pv.sku = e->>'sku')) as vid,
           nullif(trim(left(coalesce(e->>'colour', ''), 40)), '') as colour,
           sum(coalesce(nullif(e->>'quantity','')::int, 0)) as qty
      from jsonb_array_elements(p_items) e group by 1, 2 order by 1, 2
  loop
    if r.vid is null then
      return jsonb_build_object('ok', false, 'error', 'variant_not_found', 'message', 'An item in your cart is no longer available');
    end if;
    if r.qty < 1 or r.qty > 999 then
      return jsonb_build_object('ok', false, 'error', 'bad_quantity', 'message', 'Quantity must be 1 to 999', 'variant_id', r.vid);
    end if;
    declare
      v public.product_variants;
      p public.products;
    begin
      select * into v from public.product_variants where id = r.vid;
      if not found then
        return jsonb_build_object('ok', false, 'error', 'variant_not_found', 'message', 'An item is no longer available', 'variant_id', r.vid);
      end if;
      select * into p from public.products where id = v.product_id and deleted_at is null and published;
      if not found or not v.available or p.enquiry_only or v.price_mode = 'on_request' or v.price_inr is null then
        return jsonb_build_object('ok', false, 'error', 'unavailable', 'message', coalesce(p.name, 'An item') || ' is not available to buy online', 'variant_id', r.vid);
      end if;
      if r.qty < p.minimum_order_quantity then
        return jsonb_build_object('ok', false, 'error', 'below_minimum', 'message', p.name || ' needs at least ' || p.minimum_order_quantity, 'variant_id', r.vid);
      end if;
      if v.track_inventory and not v.allow_backorder and v.stock < r.qty then
        return jsonb_build_object('ok', false, 'error', 'insufficient_stock',
          'message', 'Only ' || greatest(v.stock,0) || ' left of ' || p.name || ' (' || v.title || ')',
          'variant_id', r.vid, 'available', greatest(v.stock,0));
      end if;

      v_eligible := c.id is not null
        and (cardinality(c.category_ids) = 0 or p.category_id = any (c.category_ids) or p.subcategory_ids && c.category_ids)
        and (cardinality(c.product_ids) = 0 or p.id = any (c.product_ids));

      v_line := jsonb_build_object(
        'variant_id', v.id, 'product_id', p.id, 'name', p.name, 'slug', p.slug,
        'category_id', p.category_id, 'variant_label', v.title || coalesce(' · ' || r.colour, ''),
        'options', v.options || case when r.colour is not null then jsonb_build_object('Colour', r.colour) else '{}'::jsonb end,
        'sku', v.sku, 'hsn_code', p.hsn_code,
        'image', coalesce(v.image_public_id, (select m.public_id from public.product_media m where m.product_id = p.id and m.source <> 'a_plus' order by m.sort_order, m.id limit 1)),
        'quantity', r.qty, 'unit_price', v.price_inr,
        'line_amount', round(v.price_inr * r.qty, 2),
        'gst_rate', p.gst_rate, 'eligible', v_eligible);
      v_lines := v_lines || v_line;
      v_sub := v_sub + round(v.price_inr * r.qty, 2);
      if v_eligible then v_elig_sub := v_elig_sub + round(v.price_inr * r.qty, 2); end if;
      v_n := v_n + 1;
    end;
  end loop;

  if c.id is not null then
    if v_elig_sub <= 0 then
      v_coupon_msg := 'This code does not apply to the items in your cart'; c := null;
    elsif v_elig_sub < c.min_order_inr then
      v_coupon_msg := 'Add items worth Rs ' || (c.min_order_inr - v_elig_sub) || ' more to use this code'; c := null;
    end if;
  end if;
  if c.id is not null then
    if c.kind = 'percent' then v_disc := round(v_elig_sub * c.value / 100, 2);
    elsif c.kind = 'flat' then v_disc := c.value;
    else v_disc := 0; v_free_ship := true; end if;
    if c.max_discount_inr is not null then v_disc := least(v_disc, c.max_discount_inr); end if;
    v_disc := least(v_disc, v_elig_sub);
  end if;

  v_alloc_left := v_disc;
  v_last_idx := -1;
  for v_idx in 0 .. v_n - 1 loop
    if (v_lines->v_idx->>'eligible')::boolean then v_last_idx := v_idx; end if;
  end loop;
  for v_idx in 0 .. v_n - 1 loop
    v_line := v_lines->v_idx;
    v_alloc := 0;
    if (v_line->>'eligible')::boolean and v_disc > 0 then
      if v_idx = v_last_idx then v_alloc := v_alloc_left;
      else v_alloc := round(v_disc * (v_line->>'line_amount')::numeric / v_elig_sub, 2);
      end if;
      v_alloc_left := v_alloc_left - v_alloc;
    end if;
    v_a := (v_line->>'line_amount')::numeric - v_alloc;
    select * into v_split from public._gst_split(v_a, (v_line->>'gst_rate')::numeric, v_inclusive);
    v_line := v_line || jsonb_build_object(
      'discount', v_alloc, 'taxable', v_split.taxable, 'gst', v_split.gst, 'line_total', v_split.total);
    v_lines := jsonb_set(v_lines, array[v_idx::text], v_line);
    v_taxable := v_taxable + v_split.taxable;
    v_gst := v_gst + v_split.gst;
    v_total := v_total + v_split.total;
  end loop;

  if v_free_ship or (s.free_shipping_over_inr is not null and (v_sub - v_disc) >= s.free_shipping_over_inr) then
    v_ship := 0;
  else
    select z.fee_inr into v_ship from public.shipping_zones z where lower(z.state) = lower(coalesce(p_state, ''));
    v_ship := coalesce(v_ship, s.shipping_flat_inr);
  end if;
  select * into v_ship_split from public._gst_split(v_ship, s.shipping_gst_rate, v_inclusive);
  v_taxable := v_taxable + v_ship_split.taxable;
  v_gst := v_gst + v_ship_split.gst;
  v_total := v_total + v_ship_split.total;

  if p_payment_method = 'cod' then v_cod := s.cod_fee_inr; end if;
  select * into v_cod_split from public._gst_split(v_cod, s.shipping_gst_rate, v_inclusive);
  v_taxable := v_taxable + v_cod_split.taxable;
  v_gst := v_gst + v_cod_split.gst;
  v_total := v_total + v_cod_split.total;

  if lower(coalesce(p_state, '')) = lower(s.seller_state) then
    v_cgst := round(v_gst / 2, 2); v_sgst := v_gst - v_cgst;
  else
    v_igst := v_gst;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('rate', rate, 'taxable', t, 'gst', g) order by rate), '[]'::jsonb)
    into v_breakup
    from (select (l->>'gst_rate')::numeric as rate, sum((l->>'taxable')::numeric) as t, sum((l->>'gst')::numeric) as g
            from jsonb_array_elements(v_lines) l group by 1) b;

  if c.id is not null then
    v_coupon := jsonb_build_object('id', c.id, 'code', c.code, 'applied', true, 'kind', c.kind,
                                   'discount', v_disc, 'free_shipping', v_free_ship);
  elsif v_coupon_msg is not null then
    v_coupon := jsonb_build_object('code', upper(trim(p_coupon)), 'applied', false, 'message', v_coupon_msg);
  end if;

  return jsonb_build_object(
    'ok', true, 'lines', v_lines, 'coupon', v_coupon,
    'subtotal', v_sub, 'discount', v_disc,
    'shipping', v_ship_split.total, 'shipping_net', v_ship_split.taxable,
    'cod_fee', coalesce(v_cod_split.total, 0), 'cod_fee_net', coalesce(v_cod_split.taxable, 0),
    'taxable', v_taxable, 'cgst', v_cgst, 'sgst', v_sgst, 'igst', v_igst, 'gst', v_gst,
    'total', v_total, 'total_paise', round(v_total * 100)::bigint,
    'prices_include_gst', v_inclusive, 'gst_breakup', v_breakup);
end $$;

revoke all on function public.compute_cart(jsonb, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.compute_cart(jsonb, text, text, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
