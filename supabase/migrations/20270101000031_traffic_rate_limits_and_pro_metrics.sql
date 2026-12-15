-- =====================================================================
-- Part 31: Auth-aware checkout rate limits + Supabase Pro capacity telemetry
--   * quote_cart keeps IP rate limiting (300 req / 60s / IP) for ALL users
--   * _place_order rate-limits:
--       - Guests (v_uid is null): per-IP (8 orders / 10 min / IP)
--       - Signed-in users (v_uid is not null): per phone + per email (8 / 10 min),
--         skipping IP lock so multiple logged-in buyers behind shared Wi-Fi work smoothly
--   * admin_system_health_metrics(): admin-only RPC returning live DB size & order traffic
-- =====================================================================

create or replace function public._place_order(
  p_uid uuid, p_ip text, p_items jsonb, p_email text, p_phone text, p_customer_name text,
  p_shipping_address jsonb, p_billing_address jsonb default null,
  p_coupon text default null, p_payment_method text default 'razorpay', p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  v_uid uuid := p_uid;
  v_email text;
  v_phone text;
  v_bill jsonb;
  q jsonb;
  v_order public.orders;
  v_num text;
  l jsonb;
  v_after int;
  v_track boolean;
  v_status text;
  v_pay_status text;
  v_cid uuid;
begin
  select * into s from public.store_settings;
  if p_payment_method not in ('razorpay','cod') then
    return jsonb_build_object('ok', false, 'error', 'bad_payment_method', 'message', 'Unsupported payment method');
  end if;

  -- Guest checkout only: enforce per-IP rate limit (8 orders / 10 min / IP).
  -- Signed-in users skip IP lock and are checked by phone & email below.
  if v_uid is null and p_ip is not null and not public._rate_ok('order:ip:' || p_ip, 8, 600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'message', 'Too many orders from this network. Please try again in a few minutes.');
  end if;

  if p_payment_method = 'cod' and not s.cod_enabled then
    return jsonb_build_object('ok', false, 'error', 'cod_disabled', 'message', 'Cash on delivery is not available');
  end if;

  if v_uid is not null then
    if exists (select 1 from public.profiles where id = v_uid and blocked) then
      return jsonb_build_object('ok', false, 'error', 'blocked', 'message', 'This account cannot place orders');
    end if;
    select coalesce(nullif(trim(p_email), ''), email) into v_email from public.profiles where id = v_uid;
  else
    v_email := nullif(trim(p_email), '');
  end if;
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'error', 'bad_email', 'message', 'A valid email is required');
  end if;
  v_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone := regexp_replace(v_phone, '^91(?=[6-9][0-9]{9}$)', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_phone', 'message', 'A valid 10 digit mobile number is required');
  end if;

  -- Signed-in checkout: enforce per-phone & per-email limit (8 orders / 10 min) instead of IP
  if v_uid is not null then
    if not public._rate_ok('order:phone:' || v_phone, 8, 600)
       or not public._rate_ok('order:email:' || lower(v_email), 8, 600) then
      return jsonb_build_object('ok', false, 'error', 'rate_limited', 'message', 'Too many orders placed for this phone number or email. Please wait a few minutes and try again.');
    end if;
  end if;

  if (select count(*) from public.orders where status = 'payment_pending' and placed_at > now() - interval '1 hour'
        and (lower(email) = lower(v_email) or phone = v_phone)) >= 4 then
    return jsonb_build_object('ok', false, 'error', 'too_many_pending', 'message', 'You have several unpaid orders. Please complete or wait for them to expire.');
  end if;
  if p_payment_method = 'cod' and (select count(*) from public.orders where payment_method = 'cod' and status = 'confirmed'
        and placed_at > now() - interval '1 day' and (lower(email) = lower(v_email) or phone = v_phone)) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'cod_limit', 'message', 'Too many cash on delivery orders today. Please pay online.');
  end if;
  v_bill := coalesce(p_billing_address, p_shipping_address);
  perform public._validate_address(p_shipping_address);
  perform public._validate_address(v_bill);

  q := public.compute_cart(p_items, p_coupon, p_shipping_address->>'state', v_uid, v_email, p_payment_method);
  if not (q->>'ok')::boolean then return q; end if;
  if coalesce(trim(p_coupon), '') <> '' and not coalesce((q->'coupon'->>'applied')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'coupon_invalid', 'message', q->'coupon'->>'message');
  end if;

  v_num := 'PM-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMM') || '-' || nextval('public.order_number_seq');

  if p_payment_method = 'cod' then v_status := 'confirmed'; v_pay_status := 'unpaid';
  else v_status := 'payment_pending'; v_pay_status := 'pending'; end if;
  v_cid := nullif(q->'coupon'->>'id', '')::uuid;

  insert into public.orders (
    order_number, user_id, email, phone, customer_name, status, payment_status, payment_method,
    subtotal_inr, discount_inr, shipping_inr, cod_fee_inr, taxable_inr, cgst_inr, sgst_inr, igst_inr, gst_inr, total_inr,
    prices_include_gst, coupon_id, coupon_code, shipping_address, billing_address, notes)
  values (
    v_num, v_uid, v_email, v_phone, nullif(trim(p_customer_name), ''), v_status, v_pay_status, p_payment_method,
    (q->>'subtotal')::numeric, (q->>'discount')::numeric,
    case when (q->>'prices_include_gst')::boolean then (q->>'shipping')::numeric else (q->>'shipping_net')::numeric end,
    case when (q->>'prices_include_gst')::boolean then (q->>'cod_fee')::numeric else (q->>'cod_fee_net')::numeric end,
    (q->>'taxable')::numeric, (q->>'cgst')::numeric, (q->>'sgst')::numeric, (q->>'igst')::numeric,
    (q->>'gst')::numeric, (q->>'total')::numeric,
    (q->>'prices_include_gst')::boolean, v_cid, q->'coupon'->>'code', p_shipping_address, v_bill,
    left(p_notes, 1000))
  returning * into v_order;

  for l in select * from jsonb_array_elements(q->'lines') loop
    update public.product_variants
       set stock = case when track_inventory then stock - (l->>'quantity')::int else stock end
     where id = (l->>'variant_id')::uuid
       and (not track_inventory or allow_backorder or stock >= (l->>'quantity')::int)
    returning stock, track_inventory into v_after, v_track;
    if not found then
      raise exception 'insufficient_stock: an item just sold out' using errcode = 'P0001';
    end if;
    if v_track then
      insert into public.inventory_movements (variant_id, delta, stock_after, reason, order_id, note)
      values ((l->>'variant_id')::uuid, -(l->>'quantity')::int, v_after, 'sale', v_order.id, 'Order ' || v_num);
    end if;
    insert into public.order_items (
      order_id, product_id, variant_id, name, slug, variant_label, options, sku, hsn_code, image,
      quantity, unit_price_inr, line_amount_inr, discount_inr, taxable_inr, gst_rate, gst_inr, line_total_inr)
    values (
      v_order.id, (l->>'product_id')::uuid, (l->>'variant_id')::uuid, l->>'name', l->>'slug',
      l->>'variant_label', l->'options', l->>'sku', l->>'hsn_code', l->>'image',
      (l->>'quantity')::int, (l->>'unit_price')::numeric, (l->>'line_amount')::numeric,
      (l->>'discount')::numeric, (l->>'taxable')::numeric, (l->>'gst_rate')::numeric,
      (l->>'gst')::numeric, (l->>'line_total')::numeric);
  end loop;

  if v_cid is not null then
    insert into public.coupon_redemptions (coupon_id, order_id, user_id, email, discount_inr)
    values (v_cid, v_order.id, v_uid, v_email, (q->>'discount')::numeric);
    update public.coupons set used_count = used_count + 1 where id = v_cid;
  end if;

  perform public._order_event(v_order.id, v_status,
    case when p_payment_method = 'cod' then 'Order placed (cash on delivery)' else 'Order placed, awaiting payment' end);

  if p_payment_method = 'cod' then
    perform public._queue_order_email(v_order.id, 'order_confirmation');
    perform public._queue_admin_email(v_order.id, 'admin_new_order');
  end if;

  return jsonb_build_object('ok', true, 'order_id', v_order.id, 'order_number', v_num,
    'guest_token', v_order.guest_token, 'status', v_status, 'payment_method', p_payment_method,
    'total_inr', v_order.total_inr, 'total_paise', round(v_order.total_inr * 100)::bigint);
end $$;

revoke all on function public._place_order(uuid, text, jsonb, text, text, text, jsonb, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public._place_order(uuid, text, jsonb, text, text, text, jsonb, jsonb, text, text, text) to service_role;

-- Admin capacity & Supabase Free-vs-Pro telemetry
create or replace function public.admin_system_health_metrics()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_db_bytes bigint;
  v_orders_total bigint;
  v_orders_30d bigint;
  v_orders_24h bigint;
  v_peak_hour_7d bigint;
  v_last_order_at timestamptz;
  v_email_pending bigint;
  v_rate_blocks_24h bigint;
begin
  perform public.require_admin();

  select pg_database_size(current_database()) into v_db_bytes;

  select
    count(*),
    count(*) filter (where placed_at >= now() - interval '30 days' and status <> 'payment_failed'),
    count(*) filter (where placed_at >= now() - interval '24 hours' and status <> 'payment_failed'),
    max(placed_at)
  into v_orders_total, v_orders_30d, v_orders_24h, v_last_order_at
  from public.orders;

  select coalesce(max(cnt), 0) into v_peak_hour_7d
  from (
    select date_trunc('hour', placed_at) as hr, count(*) as cnt
    from public.orders
    where placed_at >= now() - interval '7 days'
    group by 1
  ) sub;

  select count(*) into v_email_pending
  from public.email_outbox
  where status in ('pending', 'sending');

  select coalesce(sum(greatest(0, hits - case when key like 'quote:%' then 300 else 8 end)), 0)
  into v_rate_blocks_24h
  from public.rate_limits
  where window_start >= now() - interval '24 hours';

  return jsonb_build_object(
    'db_size_bytes', v_db_bytes,
    'orders_total', coalesce(v_orders_total, 0),
    'orders_30d', coalesce(v_orders_30d, 0),
    'orders_24h', coalesce(v_orders_24h, 0),
    'orders_peak_hour_7d', coalesce(v_peak_hour_7d, 0),
    'last_order_at', v_last_order_at,
    'email_outbox_pending', coalesce(v_email_pending, 0),
    'rate_limit_blocks_24h', coalesce(v_rate_blocks_24h, 0)
  );
end $$;

revoke all on function public.admin_system_health_metrics() from public, anon;
grant execute on function public.admin_system_health_metrics() to authenticated, service_role;
