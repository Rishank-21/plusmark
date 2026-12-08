-- =====================================================================
-- Part 22: Third-Party Logistics (3PL) Multi-Provider Integration
--          Supports Amazon Shipping, Shiprocket, Delhivery & Custom 3PL
-- =====================================================================

-- 1. Seed / ensure major Indian & 3PL carriers exist in public.carriers
insert into public.carriers (id, name, tracking_url_template, active) values
  ('shiprocket', 'Shiprocket', 'https://shiprocket.co/tracking/{tracking}', true),
  ('amazon_shipping', 'Amazon Shipping', 'https://track.amazon.in/tracking/{tracking}', true),
  ('delhivery', 'Delhivery', 'https://www.delhivery.com/track/package/{tracking}', true),
  ('bluedart', 'Blue Dart', 'https://www.bluedart.com/tracking?trackFor=0&trackNo={tracking}', true),
  ('dtdc', 'DTDC', 'https://www.dtdc.in/tracking/tracking_results.asp?strCnno={tracking}', true),
  ('xpressbees', 'Xpressbees', 'https://www.xpressbees.com/track?awb={tracking}', true),
  ('shadowfax', 'Shadowfax', 'https://tracker.shadowfax.in/#/track/{tracking}', true),
  ('ecom', 'Ecom Express', 'https://ecomexpress.in/tracking/?awb_field={tracking}', true),
  ('indiapost', 'India Post', 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx', true),
  ('self', 'Own delivery', null, true)
on conflict (id) do update
  set name = excluded.name,
      tracking_url_template = coalesce(public.carriers.tracking_url_template, excluded.tracking_url_template);

-- 2. Extend public.shipments with 3PL metadata, label/manifest links & live tracking scans
alter table public.shipments
  add column if not exists provider text default 'manual',
  add column if not exists provider_order_id text,
  add column if not exists provider_shipment_id text,
  add column if not exists service_name text,
  add column if not exists label_url text,
  add column if not exists manifest_url text,
  add column if not exists pickup_token text,
  add column if not exists pickup_scheduled_at timestamptz,
  add column if not exists shipping_cost_inr numeric(10,2),
  add column if not exists weight_grams int,
  add column if not exists length_cm numeric(6,2),
  add column if not exists breadth_cm numeric(6,2),
  add column if not exists height_cm numeric(6,2),
  add column if not exists last_tracked_at timestamptz,
  add column if not exists tracking_events jsonb not null default '[]'::jsonb,
  add column if not exists provider_payload jsonb;

create index if not exists shipments_provider_idx on public.shipments (provider, created_at desc);

-- 3. RLS-protected 3PL Provider Credentials & Settings (Admin + service_role ONLY)
create table if not exists public.logistics_providers (
  id text primary key check (id in ('shiprocket', 'delhivery', 'amazon_shipping', 'custom')),
  name text not null,
  enabled boolean not null default false,
  mode text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  priority int not null default 10,
  credentials jsonb not null default '{}'::jsonb,
  webhook_secret text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists logistics_providers_updated on public.logistics_providers;
create trigger logistics_providers_updated before update on public.logistics_providers
  for each row execute function public.set_updated_at();

insert into public.logistics_providers (id, name, enabled, mode, priority) values
  ('shiprocket', 'Shiprocket', true, 'sandbox', 1),
  ('delhivery', 'Delhivery', true, 'sandbox', 2),
  ('amazon_shipping', 'Amazon Shipping', true, 'sandbox', 3),
  ('custom', 'Custom 3PL / Webhook Courier', false, 'sandbox', 4)
on conflict (id) do nothing;

alter table public.logistics_providers enable row level security;
revoke all on public.logistics_providers from anon, authenticated;
grant select, insert, update, delete on public.logistics_providers to authenticated;

drop policy if exists logistics_providers_admin on public.logistics_providers;
create policy logistics_providers_admin on public.logistics_providers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Webhook idempotency & audit log for carrier push updates
create table if not exists public.shipment_webhook_events (
  id text primary key,
  provider text not null,
  event_type text not null,
  tracking_number text,
  payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  error text,
  received_at timestamptz not null default now()
);

create index if not exists shipment_webhook_events_received_idx
  on public.shipment_webhook_events (received_at desc);

alter table public.shipment_webhook_events enable row level security;
revoke all on public.shipment_webhook_events from anon, authenticated;
grant select on public.shipment_webhook_events to authenticated;

drop policy if exists shipment_webhook_events_admin on public.shipment_webhook_events;
create policy shipment_webhook_events_admin on public.shipment_webhook_events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Strip internal provider_payload from customer-facing RPCs
create or replace function public.my_orders(p_limit int default 50)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->'order'->>'placed_at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'order', to_jsonb(o) - 'guest_token' - 'admin_notes' - 'needs_attention',
      'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.name) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
      'shipments', coalesce((select jsonb_agg(to_jsonb(sh) - 'order_id' - 'provider_payload' order by sh.created_at) from public.shipments sh where sh.order_id = o.id), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'status', e.status, 'title', e.title, 'note', e.note) order by e.created_at)
                           from public.order_events e where e.order_id = o.id and e.customer_visible), '[]'::jsonb),
      'returns', coalesce((select jsonb_agg(jsonb_build_object('id', rt.id, 'return_number', rt.return_number, 'status', rt.status,
                            'reason', rt.reason, 'refund_inr', rt.refund_inr)) from public.returns rt where rt.order_id = o.id), '[]'::jsonb)) as x
      from public.orders o where o.user_id = auth.uid()
     order by o.placed_at desc limit least(greatest(p_limit, 1), 200)) s;
$$;
grant execute on function public.my_orders(int) to authenticated;

create or replace function public.get_order_by_ref(
  p_order_number text, p_email text default null, p_guest_token text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.orders; v_ip text := public._client_ip();
begin
  if v_ip is not null and not public._rate_ok('track:ip:' || v_ip, 30, 600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  select * into o from public.orders where upper(order_number) = upper(trim(p_order_number));
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not ((auth.uid() is not null and o.user_id = auth.uid())
       or (p_email is not null and lower(trim(p_email)) = lower(o.email))
       or (p_guest_token is not null and p_guest_token = o.guest_token)) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true,
    'order', to_jsonb(o) - 'guest_token' - 'admin_notes' - 'needs_attention' - 'user_id',
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.name) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'status', e.status, 'title', e.title, 'note', e.note) order by e.created_at)
                         from public.order_events e where e.order_id = o.id and e.customer_visible), '[]'::jsonb),
    'shipments', coalesce((select jsonb_agg(to_jsonb(sh) - 'order_id' - 'provider_payload' order by sh.created_at) from public.shipments sh where sh.order_id = o.id), '[]'::jsonb),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('id', rt.id, 'return_number', rt.return_number, 'status', rt.status,
                          'reason', rt.reason, 'resolution', rt.resolution, 'refund_inr', rt.refund_inr, 'created_at', rt.created_at))
                         from public.returns rt where rt.order_id = o.id), '[]'::jsonb));
end $$;

-- 6. RPC for booking/updating a 3PL shipment & dispatching order
create or replace function public.admin_upsert_3pl_shipment(
  p_order_id uuid,
  p_provider text,
  p_carrier_id text default null,
  p_carrier_name text default null,
  p_service_name text default null,
  p_tracking_number text default null,
  p_tracking_url text default null,
  p_provider_order_id text default null,
  p_provider_shipment_id text default null,
  p_label_url text default null,
  p_manifest_url text default null,
  p_pickup_token text default null,
  p_shipping_cost_inr numeric default null,
  p_weight_grams int default null,
  p_length_cm numeric default null,
  p_breadth_cm numeric default null,
  p_height_cm numeric default null,
  p_eta_from date default null,
  p_eta_to date default null,
  p_note text default null,
  p_provider_payload jsonb default null,
  p_shipment_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_id uuid;
  v_cid text;
  v_cname text;
  v_tpl text;
  v_url text;
  sh public.shipments;
begin
  perform public.require_admin();
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.status not in ('confirmed','processing','dispatched') then
    raise exception 'cannot book 3PL shipment for order in status %', o.status;
  end if;
  if coalesce(trim(p_tracking_number), '') = '' and coalesce(trim(p_tracking_url), '') = '' then
    raise exception 'AWB / tracking number is required';
  end if;

  -- Resolve carrier row safely (fallback to provider slug if custom courier not in carriers)
  select id, name, tracking_url_template into v_cid, v_cname, v_tpl
    from public.carriers where id = coalesce(nullif(trim(p_carrier_id), ''), p_provider);
  if v_cid is null then
    select id, name, tracking_url_template into v_cid, v_cname, v_tpl
      from public.carriers where id = p_provider;
  end if;

  v_cname := coalesce(nullif(trim(p_carrier_name), ''), v_cname, initcap(replace(p_provider, '_', ' ')));
  v_url := coalesce(
    nullif(trim(p_tracking_url), ''),
    case when v_tpl is not null and coalesce(trim(p_tracking_number), '') <> ''
         then replace(v_tpl, '{tracking}', trim(p_tracking_number)) end
  );

  if p_shipment_id is null then
    insert into public.shipments (
      order_id, carrier_id, carrier_name, tracking_number, tracking_url, status,
      shipped_at, eta_from, eta_to, note,
      provider, provider_order_id, provider_shipment_id, service_name,
      label_url, manifest_url, pickup_token, pickup_scheduled_at,
      shipping_cost_inr, weight_grams, length_cm, breadth_cm, height_cm,
      last_tracked_at, provider_payload
    )
    values (
      o.id, v_cid, v_cname, nullif(trim(p_tracking_number), ''), v_url, 'dispatched',
      now(), p_eta_from, p_eta_to, p_note,
      coalesce(nullif(trim(p_provider), ''), 'manual'), p_provider_order_id, p_provider_shipment_id, p_service_name,
      p_label_url, p_manifest_url, p_pickup_token, case when p_pickup_token is not null then now() else null end,
      p_shipping_cost_inr, p_weight_grams, p_length_cm, p_breadth_cm, p_height_cm,
      now(), p_provider_payload
    )
    returning id into v_id;
  else
    update public.shipments set
      carrier_id = v_cid,
      carrier_name = v_cname,
      tracking_number = nullif(trim(p_tracking_number), ''),
      tracking_url = v_url,
      status = 'dispatched',
      shipped_at = coalesce(shipped_at, now()),
      eta_from = coalesce(p_eta_from, eta_from),
      eta_to = coalesce(p_eta_to, eta_to),
      note = coalesce(p_note, note),
      provider = coalesce(nullif(trim(p_provider), ''), provider),
      provider_order_id = coalesce(p_provider_order_id, provider_order_id),
      provider_shipment_id = coalesce(p_provider_shipment_id, provider_shipment_id),
      service_name = coalesce(p_service_name, service_name),
      label_url = coalesce(p_label_url, label_url),
      manifest_url = coalesce(p_manifest_url, manifest_url),
      pickup_token = coalesce(p_pickup_token, pickup_token),
      pickup_scheduled_at = case when p_pickup_token is not null then coalesce(pickup_scheduled_at, now()) else pickup_scheduled_at end,
      shipping_cost_inr = coalesce(p_shipping_cost_inr, shipping_cost_inr),
      weight_grams = coalesce(p_weight_grams, weight_grams),
      length_cm = coalesce(p_length_cm, length_cm),
      breadth_cm = coalesce(p_breadth_cm, breadth_cm),
      height_cm = coalesce(p_height_cm, height_cm),
      last_tracked_at = now(),
      provider_payload = coalesce(p_provider_payload, provider_payload)
    where id = p_shipment_id and order_id = o.id
    returning id into v_id;
    if v_id is null then raise exception 'shipment not found'; end if;
  end if;

  select * into sh from public.shipments where id = v_id;

  perform public._order_event(
    o.id,
    null,
    'Dispatched via ' || coalesce(v_cname, 'Courier') || coalesce(' (' || nullif(trim(p_service_name), '') || ')', ''),
    'AWB: ' || coalesce(sh.tracking_number, '—') || coalesce(' · ' || nullif(trim(p_note), ''), '')
  );

  if o.status in ('confirmed', 'processing') then
    perform public._set_order_status(o.id, 'dispatched', null, false);
  end if;

  perform public._queue_order_email(
    o.id,
    'order_shipped',
    jsonb_build_object('shipment', to_jsonb(sh) - 'provider_payload'),
    o.id || ':shipped:' || v_id || ':' || coalesce(sh.tracking_number, '')
  );

  return v_id;
end $$;

revoke execute on function public.admin_upsert_3pl_shipment(
  uuid, text, text, text, text, text, text, text, text, text, text, text,
  numeric, int, numeric, numeric, numeric, date, date, text, jsonb, uuid
) from public, anon;
grant execute on function public.admin_upsert_3pl_shipment(
  uuid, text, text, text, text, text, text, text, text, text, text, text,
  numeric, int, numeric, numeric, numeric, date, date, text, jsonb, uuid
) to authenticated, service_role;

-- 7. Unified tracking update helper (invoked by webhook Edge Function or Admin tracking sync)
create or replace function public._apply_shipment_tracking_update(
  p_shipment_id uuid,
  p_status text,
  p_location text default null,
  p_activity text default null,
  p_event_time timestamptz default now(),
  p_eta_to date default null,
  p_tracking_events jsonb default null,
  p_raw jsonb default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sh public.shipments;
  o public.orders;
  v_norm text;
  v_changed boolean := false;
begin
  select * into sh from public.shipments where id = p_shipment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'shipment_not_found');
  end if;

  v_norm := case
    when p_status in ('pending','dispatched','in_transit','out_for_delivery','delivered','failed','returned') then p_status
    else sh.status
  end;

  v_changed := (v_norm is distinct from sh.status);

  update public.shipments set
    status = v_norm,
    delivered_at = case when v_norm = 'delivered' then coalesce(delivered_at, p_event_time, now()) else delivered_at end,
    eta_to = coalesce(p_eta_to, eta_to),
    last_tracked_at = now(),
    tracking_events = case
      when p_tracking_events is not null and jsonb_typeof(p_tracking_events) = 'array' then p_tracking_events
      else tracking_events
    end,
    provider_payload = coalesce(p_raw, provider_payload)
  where id = sh.id
  returning * into sh;

  select * into o from public.orders where id = sh.order_id for update;
  if found then
    if v_changed or nullif(trim(p_activity), '') is not null then
      perform public._order_event(
        o.id,
        null,
        coalesce(nullif(trim(sh.carrier_name), ''), 'Courier') || ': ' || coalesce(nullif(trim(p_activity), ''), replace(v_norm, '_', ' ')),
        trim(coalesce(nullif(trim(p_location), ''), '') || case when sh.tracking_number is not null then ' · AWB ' || sh.tracking_number else '' end),
        true
      );
    end if;

    if v_norm = 'delivered' and o.status = 'dispatched' then
      if not exists (select 1 from public.shipments where order_id = o.id and status <> 'delivered') then
        perform public._set_order_status(o.id, 'delivered', 'Delivered per ' || coalesce(sh.carrier_name, '3PL carrier'), true);
      end if;
    elsif v_norm in ('failed', 'returned') and o.status in ('dispatched', 'confirmed', 'processing') then
      update public.orders
         set needs_attention = coalesce(sh.carrier_name, 'Courier') || ' reported ' || replace(v_norm, '_', ' ') || coalesce(': ' || nullif(trim(p_activity), ''), '')
       where id = o.id;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'shipment_id', sh.id, 'order_id', sh.order_id, 'status', sh.status);
end $$;

revoke all on function public._apply_shipment_tracking_update(uuid, text, text, text, timestamptz, date, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.admin_sync_shipment_tracking(
  p_shipment_id uuid,
  p_status text,
  p_location text default null,
  p_activity text default null,
  p_event_time timestamptz default now(),
  p_eta_to date default null,
  p_tracking_events jsonb default null,
  p_raw jsonb default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  return public._apply_shipment_tracking_update(
    p_shipment_id, p_status, p_location, p_activity, p_event_time, p_eta_to, p_tracking_events, p_raw
  );
end $$;

revoke execute on function public.admin_sync_shipment_tracking(uuid, text, text, text, timestamptz, date, jsonb, jsonb) from public, anon;
grant execute on function public.admin_sync_shipment_tracking(uuid, text, text, text, timestamptz, date, jsonb, jsonb) to authenticated, service_role;

create or replace function public.process_logistics_webhook_update(
  p_tracking_number text,
  p_status text,
  p_location text default null,
  p_activity text default null,
  p_event_time timestamptz default now(),
  p_eta_to date default null,
  p_tracking_events jsonb default null,
  p_raw jsonb default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ship_id uuid;
begin
  select id into v_ship_id
    from public.shipments
   where lower(trim(tracking_number)) = lower(trim(coalesce(p_tracking_number, '')))
   order by created_at desc
   limit 1;
  if v_ship_id is null then
    return jsonb_build_object('ok', false, 'error', 'tracking_not_found');
  end if;
  return public._apply_shipment_tracking_update(
    v_ship_id, p_status, p_location, p_activity, p_event_time, p_eta_to, p_tracking_events, p_raw
  );
end $$;

revoke all on function public.process_logistics_webhook_update(text, text, text, text, timestamptz, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.process_logistics_webhook_update(text, text, text, text, timestamptz, date, jsonb, jsonb) to service_role;
