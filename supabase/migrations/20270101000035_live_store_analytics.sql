-- =====================================================================
-- Part 35: Live Store Analytics, Traffic, Trending & Active Carts
--   * store_analytics_events: compact page_view / product_view /
--     add_to_cart / begin_checkout stream for both guests & signed-in users
--   * guest_cart_snapshots: anonymous cart snapshot per browser session
--     so admins see true "most added to cart" across guests + users
--   * track_store_event(): rate-limited public write RPC (skips /admin)
--   * sync_guest_cart_snapshot(): rate-limited anon write RPC
--   * admin_live_stats(p_window): require_admin() single-roundtrip analytics RPC
-- =====================================================================

-- 1. Analytics event stream (RLS closed; writes via RPC, reads via require_admin RPC)
create table if not exists public.store_analytics_events (
  id bigint generated always as identity primary key,
  session_id text not null check (length(session_id) between 8 and 64),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('page_view', 'product_view', 'add_to_cart', 'begin_checkout')),
  path text,
  product_slug text,
  variant_id text,
  quantity int check (quantity is null or quantity between 1 and 999),
  device text check (device is null or device in ('mobile', 'tablet', 'desktop')),
  referrer_host text,
  created_at timestamptz not null default now()
);

create index if not exists store_analytics_events_created_idx
  on public.store_analytics_events (created_at desc);

create index if not exists store_analytics_events_type_created_idx
  on public.store_analytics_events (event_type, created_at desc);

create index if not exists store_analytics_events_product_idx
  on public.store_analytics_events (product_slug, event_type, created_at desc)
  where product_slug is not null;

create index if not exists store_analytics_events_session_idx
  on public.store_analytics_events (session_id, created_at desc);

alter table public.store_analytics_events enable row level security;
revoke all on public.store_analytics_events from anon, authenticated;

-- 2. Anonymous guest cart snapshots (signed-in users already use public.customer_carts)
create table if not exists public.guest_cart_snapshots (
  session_id text primary key check (length(session_id) between 8 and 64),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  updated_at timestamptz not null default now()
);

create index if not exists guest_cart_snapshots_updated_idx
  on public.guest_cart_snapshots (updated_at desc);

alter table public.guest_cart_snapshots enable row level security;
revoke all on public.guest_cart_snapshots from anon, authenticated;

-- 3. Rate-limited public event ingest RPC (no cookies / no IP stored)
create or replace function public.track_store_event(
  p_session_id text,
  p_event_type text,
  p_path text default null,
  p_product_slug text default null,
  p_variant_id text default null,
  p_quantity int default null,
  p_device text default null,
  p_referrer_host text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := public._client_ip();
  v_sid text := left(btrim(coalesce(p_session_id, '')), 64);
  v_path text := nullif(left(split_part(split_part(btrim(coalesce(p_path, '')), '?', 1), '#', 1), 200), '');
  v_slug text := nullif(left(btrim(coalesce(p_product_slug, '')), 120), '');
  v_vid text := nullif(left(btrim(coalesce(p_variant_id, '')), 120), '');
  v_ref text := nullif(lower(left(btrim(coalesce(p_referrer_host, '')), 100)), '');
  v_dev text := case when p_device in ('mobile', 'tablet', 'desktop') then p_device else null end;
  v_qty int := case when p_quantity is not null then greatest(1, least(999, p_quantity)) else null end;
begin
  if length(v_sid) < 8 then
    return;
  end if;
  if p_event_type not in ('page_view', 'product_view', 'add_to_cart', 'begin_checkout') then
    return;
  end if;
  if v_path is not null and (v_path = '/admin' or v_path like '/admin/%') then
    return;
  end if;
  if v_ip is not null and not public._rate_ok('ev:ip:' || v_ip, 120, 60) then
    return;
  end if;

  insert into public.store_analytics_events (
    session_id, user_id, event_type, path, product_slug, variant_id, quantity, device, referrer_host
  )
  values (
    v_sid, auth.uid(), p_event_type, v_path, v_slug, v_vid, v_qty, v_dev, v_ref
  );

  -- Probabilistic housekeeping (~1% of writes) to keep free-tier DB lean forever.
  if random() < 0.01 then
    delete from public.store_analytics_events where created_at < now() - interval '45 days';
    delete from public.guest_cart_snapshots where updated_at < now() - interval '30 days';
  end if;
end $$;

revoke all on function public.track_store_event(text, text, text, text, text, int, text, text) from public;
grant execute on function public.track_store_event(text, text, text, text, text, int, text, text) to anon, authenticated;

-- 4. Rate-limited guest cart snapshot sync (signed-in users use customer_carts instead)
create or replace function public.sync_guest_cart_snapshot(
  p_session_id text,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := public._client_ip();
  v_sid text := left(btrim(coalesce(p_session_id, '')), 64);
  v_clean jsonb := '[]'::jsonb;
begin
  if auth.uid() is not null or length(v_sid) < 8 then
    return;
  end if;
  if v_ip is not null and not public._rate_ok('gcart:ip:' || v_ip, 40, 60) then
    return;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'productId', left(coalesce(x->>'productId', ''), 120),
        'variantId', left(coalesce(x->>'variantId', ''), 120),
        'colour', nullif(left(coalesce(x->>'colour', ''), 60), ''),
        'quantity', case
          when coalesce(x->>'quantity', '') ~ '^[0-9]+$' then greatest(1, least(999, (x->>'quantity')::int))
          else 1
        end,
        'addedAt', x->>'addedAt'
      )
    ),
    '[]'::jsonb
  )
  into v_clean
  from (
    select el as x
    from jsonb_array_elements(p_items) el
    where jsonb_typeof(el) = 'object'
      and coalesce(el->>'productId', '') <> ''
    limit 30
  ) trimmed;

  if jsonb_array_length(v_clean) = 0 then
    delete from public.guest_cart_snapshots where session_id = v_sid;
    return;
  end if;

  insert into public.guest_cart_snapshots (session_id, items, updated_at)
  values (v_sid, v_clean, now())
  on conflict (session_id) do update set
    items = excluded.items,
    updated_at = now();
end $$;

revoke all on function public.sync_guest_cart_snapshot(text, jsonb) from public, authenticated;
grant execute on function public.sync_guest_cart_snapshot(text, jsonb) to anon;

-- 5. Single-roundtrip admin live stats, trending, funnel, and active carts RPC
create or replace function public.admin_live_stats(p_window text default '7d')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_win text := case when p_window in ('15m', '24h', '7d', '30d') then p_window else '7d' end;
  v_since timestamptz := case
    when v_win = '15m' then now() - interval '15 minutes'
    when v_win = '24h' then now() - interval '24 hours'
    when v_win = '30d' then now() - interval '30 days'
    else now() - interval '7 days'
  end;
  v_bucket text := case
    when v_win = '15m' then 'minute'
    when v_win = '24h' then 'hour'
    else 'day'
  end;
  v_overview jsonb;
  v_series jsonb;
  v_funnel jsonb;
  v_devices jsonb;
  v_referrers jsonb;
  v_top_pages jsonb;
  v_trending jsonb;
  v_purchased jsonb;
  v_most_carted jsonb;
  v_most_wishlisted jsonb;
  v_active_carts jsonb;
  v_recent jsonb;
  v_total_users bigint;
  v_new_users_win bigint;
  v_new_users_24h bigint;
  v_live_15m bigint;
  v_live_users_15m bigint;
  v_unique_vis bigint;
  v_logged_vis bigint;
  v_guest_vis bigint;
  v_page_views bigint;
  v_prod_views bigint;
  v_add_events bigint;
  v_chk_events bigint;
  v_orders_win bigint;
  v_rev_win numeric(14,2);
  v_user_carts_cnt bigint;
  v_guest_carts_cnt bigint;
  v_cart_value numeric(14,2);
  v_wishlist_total bigint;
begin
  perform public.require_admin();

  -- Customer counts
  select
    count(*),
    count(*) filter (where created_at >= v_since),
    count(*) filter (where created_at >= now() - interval '24 hours')
  into v_total_users, v_new_users_win, v_new_users_24h
  from public.profiles
  where role = 'customer';

  -- Live 15m heartbeat
  select
    count(distinct session_id),
    count(distinct user_id) filter (where user_id is not null)
  into v_live_15m, v_live_users_15m
  from public.store_analytics_events
  where created_at >= now() - interval '15 minutes';

  -- Window traffic metrics
  select
    count(distinct session_id),
    count(distinct user_id) filter (where user_id is not null),
    count(distinct session_id) filter (where user_id is null),
    count(*) filter (where event_type = 'page_view'),
    count(*) filter (where event_type = 'product_view'),
    count(*) filter (where event_type = 'add_to_cart'),
    count(*) filter (where event_type = 'begin_checkout')
  into
    v_unique_vis, v_logged_vis, v_guest_vis,
    v_page_views, v_prod_views, v_add_events, v_chk_events
  from public.store_analytics_events
  where created_at >= v_since;

  -- Window completed/active orders (exclude payment_failed & cancelled)
  select
    count(*),
    coalesce(sum(total_inr), 0)
  into v_orders_win, v_rev_win
  from public.orders
  where placed_at >= v_since
    and status not in ('payment_failed', 'cancelled');

  -- Wishlist count
  select count(*) into v_wishlist_total from public.saved_boards;

  -- Unified active carts CTE materialized into temp-free JSON blocks
  with raw_carts as (
    select
      'u:' || cc.user_id::text as cart_key,
      'user'::text as kind,
      cc.user_id,
      coalesce(nullif(btrim(pr.full_name), ''), nullif(split_part(coalesce(pr.email, ''), '@', 1), ''), 'Customer') as display_name,
      pr.email,
      pr.phone,
      cc.coupon_code,
      cc.updated_at,
      cc.items
    from public.customer_carts cc
    left join public.profiles pr on pr.id = cc.user_id
    where jsonb_typeof(cc.items) = 'array'
      and jsonb_array_length(cc.items) > 0
    union all
    select
      'g:' || gs.session_id as cart_key,
      'guest'::text as kind,
      null::uuid as user_id,
      'Guest · ' || right(gs.session_id, 6) as display_name,
      null::text as email,
      null::text as phone,
      null::text as coupon_code,
      gs.updated_at,
      gs.items
    from public.guest_cart_snapshots gs
    where gs.updated_at >= now() - interval '30 days'
      and jsonb_typeof(gs.items) = 'array'
      and jsonb_array_length(gs.items) > 0
  ),
  expanded as (
    select
      rc.cart_key,
      rc.kind,
      rc.user_id,
      rc.display_name,
      rc.email,
      rc.phone,
      rc.coupon_code,
      rc.updated_at,
      el->>'productId' as raw_slug,
      el->>'variantId' as raw_vid,
      nullif(el->>'colour', '') as colour,
      case
        when coalesce(el->>'quantity', '') ~ '^[0-9]+$' then greatest(1, least(999, (el->>'quantity')::int))
        else 1
      end as qty,
      coalesce(p.slug, el->>'productId') as product_slug,
      coalesce(p.name, el->>'productId') as product_name,
      coalesce(pv.title, el->>'variantId', 'Standard') as variant_label,
      pv.sku,
      pv.price_inr as unit_price_inr,
      coalesce(pv.available, true) as in_stock,
      coalesce(pv.price_inr, 0) * (
        case
          when coalesce(el->>'quantity', '') ~ '^[0-9]+$' then greatest(1, least(999, (el->>'quantity')::int))
          else 1
        end
      ) as line_total_inr
    from raw_carts rc
    cross join lateral jsonb_array_elements(rc.items) el
    left join public.products p
      on (p.slug = el->>'productId' or p.id::text = el->>'productId')
     and p.deleted_at is null
    left join lateral (
      select v.title, v.sku, v.price_inr, v.available
      from public.product_variants v
      where (p.id is null or v.product_id = p.id)
        and (v.id::text = el->>'variantId' or v.external_ref = el->>'variantId' or v.sku = el->>'variantId')
      limit 1
    ) pv on true
    where coalesce(el->>'productId', '') <> ''
  ),
  cart_totals as (
    select
      cart_key, kind, user_id, display_name, email, phone, coupon_code, updated_at,
      count(*)::int as item_count,
      coalesce(sum(qty), 0)::int as total_qty,
      coalesce(sum(line_total_inr), 0)::numeric(14,2) as cart_value_inr,
      jsonb_agg(
        jsonb_build_object(
          'product_slug', product_slug,
          'name', product_name,
          'variant_label', variant_label,
          'colour', colour,
          'sku', sku,
          'quantity', qty,
          'unit_price_inr', unit_price_inr,
          'line_total_inr', line_total_inr,
          'in_stock', in_stock
        )
        order by line_total_inr desc, product_name asc
      ) as items
    from expanded
    group by cart_key, kind, user_id, display_name, email, phone, coupon_code, updated_at
  ),
  wish_counts as (
    select product_id as product_slug, count(*)::int as saves
    from public.saved_boards
    group by product_id
  ),
  carted_agg as (
    select
      e.product_slug,
      max(e.product_name) as name,
      count(distinct e.cart_key) filter (where e.kind = 'user')::int as user_carts,
      count(distinct e.cart_key) filter (where e.kind = 'guest')::int as guest_carts,
      count(distinct e.cart_key)::int as total_carts,
      coalesce(sum(e.qty), 0)::int as total_qty,
      coalesce(sum(e.line_total_inr), 0)::numeric(14,2) as cart_value_inr,
      coalesce(max(wc.saves), 0)::int as wishlist_count
    from expanded e
    left join wish_counts wc on wc.product_slug = e.product_slug
    group by e.product_slug
    order by total_carts desc, total_qty desc, cart_value_inr desc
    limit 20
  )
  select
    count(*) filter (where kind = 'user'),
    count(*) filter (where kind = 'guest'),
    coalesce(sum(cart_value_inr), 0),
    coalesce(
      (select jsonb_agg(to_jsonb(ct) order by case when ct.kind = 'user' then 0 else 1 end, ct.updated_at desc)
       from (select * from cart_totals order by updated_at desc limit 40) ct),
      '[]'::jsonb
    ),
    coalesce(
      (select jsonb_agg(to_jsonb(ca) order by ca.total_carts desc, ca.total_qty desc) from carted_agg ca),
      '[]'::jsonb
    )
  into v_user_carts_cnt, v_guest_carts_cnt, v_cart_value, v_active_carts, v_most_carted
  from cart_totals;

  -- Traffic time series (IST)
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'label', case
          when v_win = '15m' then to_char(bucket at time zone 'Asia/Kolkata', 'HH24:MI')
          when v_win = '24h' then to_char(bucket at time zone 'Asia/Kolkata', 'HH24:00')
          else to_char(bucket at time zone 'Asia/Kolkata', 'DD Mon')
        end,
        'visitors', visitors,
        'page_views', page_views,
        'product_views', product_views,
        'add_to_cart', add_to_cart,
        'orders', orders
      )
      order by bucket asc
    ),
    '[]'::jsonb
  )
  into v_series
  from (
    select
      eb.bucket,
      eb.visitors,
      eb.page_views,
      eb.product_views,
      eb.add_to_cart,
      coalesce((
        select count(*)::int
        from public.orders o
        where date_trunc(v_bucket, o.placed_at) = eb.bucket
          and o.status not in ('payment_failed', 'cancelled')
      ), 0) as orders
    from (
      select
        date_trunc(v_bucket, ev.created_at) as bucket,
        count(distinct ev.session_id)::int as visitors,
        count(*) filter (where ev.event_type = 'page_view')::int as page_views,
        count(*) filter (where ev.event_type = 'product_view')::int as product_views,
        count(*) filter (where ev.event_type = 'add_to_cart')::int as add_to_cart
      from public.store_analytics_events ev
      where ev.created_at >= v_since
      group by 1
    ) eb
    order by eb.bucket asc
  ) s;

  -- Funnel
  v_funnel := jsonb_build_object(
    'visitors', coalesce(v_unique_vis, 0),
    'product_views', coalesce(v_prod_views, 0),
    'add_to_cart', coalesce(v_add_events, 0),
    'checkout_starts', coalesce(v_chk_events, 0),
    'orders', coalesce(v_orders_win, 0)
  );

  -- Devices
  select coalesce(
    jsonb_agg(jsonb_build_object('device', device, 'visitors', visitors) order by visitors desc),
    '[]'::jsonb
  )
  into v_devices
  from (
    select coalesce(device, 'unknown') as device, count(distinct session_id)::int as visitors
    from public.store_analytics_events
    where created_at >= v_since
    group by 1
  ) d;

  -- Referrers
  select coalesce(
    jsonb_agg(jsonb_build_object('source', src, 'visitors', visitors) order by visitors desc),
    '[]'::jsonb
  )
  into v_referrers
  from (
    select coalesce(nullif(referrer_host, ''), 'direct') as src, count(distinct session_id)::int as visitors
    from public.store_analytics_events
    where created_at >= v_since
      and event_type = 'page_view'
    group by 1
    order by 2 desc
    limit 8
  ) r;

  -- Top pages
  select coalesce(
    jsonb_agg(jsonb_build_object('path', path, 'views', views, 'visitors', visitors) order by views desc),
    '[]'::jsonb
  )
  into v_top_pages
  from (
    select path, count(*)::int as views, count(distinct session_id)::int as visitors
    from public.store_analytics_events
    where created_at >= v_since
      and event_type = 'page_view'
      and path is not null
    group by path
    order by 2 desc
    limit 12
  ) tp;

  -- Top purchased products in window
  select coalesce(
    jsonb_agg(to_jsonb(bp) order by bp.revenue_inr desc, bp.units desc),
    '[]'::jsonb
  )
  into v_purchased
  from (
    select
      coalesce(oi.slug, p.slug, oi.sku) as product_slug,
      max(oi.name) as name,
      coalesce(sum(oi.quantity), 0)::int as units,
      count(distinct o.id)::int as orders,
      coalesce(sum(oi.line_total_inr), 0)::numeric(14,2) as revenue_inr
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products p on p.id = oi.product_id
    where o.placed_at >= v_since
      and o.status not in ('payment_failed', 'cancelled')
    group by 1
    order by revenue_inr desc, units desc
    limit 15
  ) bp;

  -- Most wishlisted products
  select coalesce(
    jsonb_agg(to_jsonb(wl) order by wl.saves desc, wl.name asc),
    '[]'::jsonb
  )
  into v_most_wishlisted
  from (
    select
      sb.product_id as product_slug,
      coalesce(p.name, sb.product_id) as name,
      count(*)::int as saves
    from public.saved_boards sb
    left join public.products p on p.slug = sb.product_id and p.deleted_at is null
    group by sb.product_id, p.name
    order by 3 desc
    limit 12
  ) wl;

  -- Trending products combining live views + add-to-cart + active carts + wishlists + purchases
  with ev_stats as (
    select
      product_slug,
      count(*) filter (where event_type = 'product_view')::int as views,
      count(distinct session_id) filter (where event_type = 'product_view')::int as unique_viewers,
      count(*) filter (where event_type = 'add_to_cart')::int as add_to_cart
    from public.store_analytics_events
    where created_at >= v_since
      and product_slug is not null
    group by product_slug
  ),
  pur_stats as (
    select
      coalesce(oi.slug, p.slug) as product_slug,
      coalesce(sum(oi.quantity), 0)::int as purchased_units,
      coalesce(sum(oi.line_total_inr), 0)::numeric(14,2) as revenue_inr
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products p on p.id = oi.product_id
    where o.placed_at >= v_since
      and o.status not in ('payment_failed', 'cancelled')
      and coalesce(oi.slug, p.slug) is not null
    group by 1
  ),
  wl_stats as (
    select product_id as product_slug, count(*)::int as wishlists
    from public.saved_boards
    group by product_id
  ),
  cart_stats as (
    select
      (el->>'product_slug') as product_slug,
      coalesce((el->>'total_carts')::int, 0) as active_carts
    from jsonb_array_elements(coalesce(v_most_carted, '[]'::jsonb)) el
  ),
  all_slugs as (
    select product_slug from ev_stats
    union select product_slug from pur_stats
    union select product_slug from wl_stats
    union select product_slug from cart_stats
  )
  select coalesce(
    jsonb_agg(to_jsonb(tr) order by tr.trend_score desc, tr.views desc),
    '[]'::jsonb
  )
  into v_trending
  from (
    select
      a.product_slug,
      coalesce(p.name, a.product_slug) as name,
      coalesce(es.views, 0) as views,
      coalesce(es.unique_viewers, 0) as unique_viewers,
      coalesce(es.add_to_cart, 0) as add_to_cart,
      coalesce(cs.active_carts, 0) as active_carts,
      coalesce(ws.wishlists, 0) as wishlists,
      coalesce(ps.purchased_units, 0) as purchased_units,
      coalesce(ps.revenue_inr, 0)::numeric(14,2) as revenue_inr,
      (
        coalesce(es.views, 0) * 1
        + coalesce(es.add_to_cart, 0) * 5
        + coalesce(cs.active_carts, 0) * 4
        + coalesce(ws.wishlists, 0) * 3
        + coalesce(ps.purchased_units, 0) * 12
      )::int as trend_score
    from all_slugs a
    left join public.products p on p.slug = a.product_slug and p.deleted_at is null
    left join ev_stats es on es.product_slug = a.product_slug
    left join pur_stats ps on ps.product_slug = a.product_slug
    left join wl_stats ws on ws.product_slug = a.product_slug
    left join cart_stats cs on cs.product_slug = a.product_slug
    where (coalesce(es.views, 0) + coalesce(es.add_to_cart, 0) + coalesce(cs.active_carts, 0) + coalesce(ws.wishlists, 0) + coalesce(ps.purchased_units, 0)) > 0
    order by trend_score desc, views desc
    limit 15
  ) tr;

  -- Recent live activity ticker (latest 20 events)
  select coalesce(
    jsonb_agg(to_jsonb(ra) order by ra.created_at desc),
    '[]'::jsonb
  )
  into v_recent
  from (
    select
      ev.event_type,
      case when ev.user_id is not null then 'user' else 'guest' end as kind,
      coalesce(nullif(btrim(pr.full_name), ''), nullif(split_part(coalesce(pr.email, ''), '@', 1), ''), 'Guest · ' || right(ev.session_id, 6)) as actor,
      ev.product_slug,
      p.name as product_name,
      ev.path,
      ev.quantity,
      ev.device,
      ev.created_at
    from public.store_analytics_events ev
    left join public.profiles pr on pr.id = ev.user_id
    left join public.products p on p.slug = ev.product_slug and p.deleted_at is null
    order by ev.created_at desc
    limit 20
  ) ra;

  v_overview := jsonb_build_object(
    'total_registered_users', coalesce(v_total_users, 0),
    'new_users_window', coalesce(v_new_users_win, 0),
    'new_users_24h', coalesce(v_new_users_24h, 0),
    'live_visitors_15m', coalesce(v_live_15m, 0),
    'live_logged_in_15m', coalesce(v_live_users_15m, 0),
    'unique_visitors_window', coalesce(v_unique_vis, 0),
    'logged_in_visitors_window', coalesce(v_logged_vis, 0),
    'guest_visitors_window', coalesce(v_guest_vis, 0),
    'page_views_window', coalesce(v_page_views, 0),
    'product_views_window', coalesce(v_prod_views, 0),
    'add_to_cart_events_window', coalesce(v_add_events, 0),
    'checkout_starts_window', coalesce(v_chk_events, 0),
    'orders_window', coalesce(v_orders_win, 0),
    'revenue_window_inr', coalesce(v_rev_win, 0),
    'active_user_carts_count', coalesce(v_user_carts_cnt, 0),
    'active_guest_carts_count', coalesce(v_guest_carts_cnt, 0),
    'active_cart_value_inr', coalesce(v_cart_value, 0),
    'total_wishlist_saves', coalesce(v_wishlist_total, 0)
  );

  return jsonb_build_object(
    'window', v_win,
    'generated_at', now(),
    'overview', v_overview,
    'traffic_series', coalesce(v_series, '[]'::jsonb),
    'funnel', coalesce(v_funnel, '{}'::jsonb),
    'devices', coalesce(v_devices, '[]'::jsonb),
    'referrers', coalesce(v_referrers, '[]'::jsonb),
    'top_pages', coalesce(v_top_pages, '[]'::jsonb),
    'trending_products', coalesce(v_trending, '[]'::jsonb),
    'top_purchased_products', coalesce(v_purchased, '[]'::jsonb),
    'most_carted_products', coalesce(v_most_carted, '[]'::jsonb),
    'most_wishlisted_products', coalesce(v_most_wishlisted, '[]'::jsonb),
    'active_carts', coalesce(v_active_carts, '[]'::jsonb),
    'recent_activity', coalesce(v_recent, '[]'::jsonb)
  );
end $$;

revoke all on function public.admin_live_stats(text) from public, anon;
grant execute on function public.admin_live_stats(text) to authenticated, service_role;
