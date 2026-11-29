-- =====================================================================
-- Part 16: Amazon & Flipkart marketplace price comparison fields
-- =====================================================================

alter table public.products
  add column if not exists amazon_url text,
  add column if not exists amazon_price_inr numeric(12,2) check (amazon_price_inr is null or amazon_price_inr > 0),
  add column if not exists flipkart_url text,
  add column if not exists flipkart_price_inr numeric(12,2) check (flipkart_price_inr is null or flipkart_price_inr > 0),
  add column if not exists marketplace_updated_at timestamptz;

-- Recreate product_listing view so p.* exposes the new marketplace columns
drop view if exists public.product_listing;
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

-- Update admin_upsert_product to persist amazon/flipkart URLs and fetched prices cleanly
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
    featured = rec.featured, sort_order = rec.sort_order, deleted_at = rec.deleted_at,
    amazon_url = nullif(trim(rec.amazon_url), ''),
    amazon_price_inr = case when rec.amazon_price_inr is not null and rec.amazon_price_inr > 0 then rec.amazon_price_inr else null end,
    flipkart_url = nullif(trim(rec.flipkart_url), ''),
    flipkart_price_inr = case when rec.flipkart_price_inr is not null and rec.flipkart_price_inr > 0 then rec.flipkart_price_inr else null end,
    marketplace_updated_at = rec.marketplace_updated_at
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
