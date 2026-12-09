-- =====================================================================
-- Part 24: Warehouse Packing Stages (ready_to_pack -> packed -> ready_to_dispatch)
--          + Strict Ready-to-Dispatch Gate before ANY Manual or 3PL Assignment
-- =====================================================================

-- 1. Expand orders.status CHECK constraint safely without assuming constraint name
do $$
declare
  v_cname text;
begin
  select c.conname into v_cname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'orders'
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%payment_pending%'
   limit 1;

  if v_cname is not null then
    execute format('alter table public.orders drop constraint %I', v_cname);
  end if;

  alter table public.orders
    add constraint orders_status_check check (status in (
      'placed', 'payment_pending', 'payment_failed', 'confirmed',
      'ready_to_pack', 'packed', 'processing', 'ready_to_dispatch',
      'dispatched', 'delivered', 'cancelled',
      'return_requested', 'refund_processing', 'refunded'
    ));
end $$;

-- 2. Update status transition rules:
--    - Cannot jump from placed/confirmed/ready_to_pack/packed straight to dispatched
--    - Can move step-by-step (ready_to_pack -> packed -> ready_to_dispatch) OR directly to ready_to_dispatch
create or replace function public._set_order_status(p_order uuid, p_status text, p_note text, p_notify boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_ok boolean;
  v_amt numeric;
  v_refundable numeric;
  v_fee numeric := 0;
  v_pol jsonb;
  v_enabled boolean := false;
  v_charge_name text := 'Cancellation & Handling Charge';
  v_charge_inr numeric := 0;
  v_window_mins int := 60;
  v_elapsed_mins numeric := 0;
  v_reason text := 'Order cancelled';
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.status = p_status then return; end if;

  v_ok := case o.status
    when 'placed' then p_status in ('confirmed','ready_to_pack','packed','ready_to_dispatch','cancelled')
    when 'payment_pending' then p_status in ('cancelled')
    when 'payment_failed' then p_status in ('cancelled')
    when 'confirmed' then p_status in ('ready_to_pack','packed','ready_to_dispatch','processing','cancelled')
    when 'ready_to_pack' then p_status in ('packed','ready_to_dispatch','cancelled')
    when 'packed' then p_status in ('ready_to_dispatch','cancelled')
    when 'processing' then p_status in ('packed','ready_to_dispatch','dispatched','cancelled')
    when 'ready_to_dispatch' then p_status in ('dispatched','cancelled')
    when 'dispatched' then p_status in ('delivered')
    when 'delivered' then p_status in ('return_requested')
    when 'return_requested' then p_status in ('delivered','refund_processing')
    when 'refund_processing' then p_status in ('refunded','delivered')
    else false end;

  if not v_ok then
    raise exception 'Cannot move order from % to %', replace(o.status, '_', ' '), replace(p_status, '_', ' ');
  end if;

  if p_status = 'dispatched' and not exists (select 1 from public.shipments where order_id = o.id) then
    raise exception 'Assign a courier / tracking number after Ready to dispatch before moving to dispatched';
  end if;

  update public.orders set status = p_status,
      dispatched_at = case when p_status = 'dispatched' then coalesce(dispatched_at, now()) else dispatched_at end,
      delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
      cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end
   where id = o.id;

  if p_status = 'cancelled' then
    perform public._order_release_stock(o.id, 'sale_cancelled');
    if o.payment_status in ('paid','partially_refunded') and o.total_inr - o.refunded_inr > 0
       and not exists (select 1 from public.refunds where order_id = o.id and status in ('pending','processed')) then
      v_refundable := round(o.total_inr - o.refunded_inr, 2);

      select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';
      if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
        v_enabled := coalesce((v_pol->>'enabled')::boolean, false);
        v_charge_name := coalesce(nullif(trim(v_pol->>'chargeName'), ''), 'Cancellation & Handling Charge');
        v_charge_inr := greatest(0, coalesce((v_pol->>'chargeInr')::numeric, 0));
        v_window_mins := greatest(0, coalesce((v_pol->>'freeWindowMinutes')::int, 60));
      end if;

      v_elapsed_mins := extract(epoch from (now() - coalesce(o.paid_at, o.placed_at))) / 60.0;
      if v_enabled and v_charge_inr > 0 and (v_window_mins <= 0 or v_elapsed_mins > v_window_mins) then
        v_fee := least(round(v_charge_inr, 2), v_refundable);
        v_amt := greatest(0, round(v_refundable - v_fee, 2));
        v_reason := 'Order cancelled - ' || v_charge_name || ': Rs ' || trim(to_char(v_fee, 'FM999999990.00'));
      else
        v_fee := 0;
        v_amt := v_refundable;
        v_reason := 'Order cancelled (Full refund)';
      end if;

      if v_amt > 0 then
        insert into public.refunds (order_id, payment_id, amount_inr, reason, created_by)
        values (o.id, (select id from public.payments where order_id = o.id and status in ('captured','partially_refunded') order by created_at limit 1),
                v_amt, v_reason, auth.uid());
        update public.orders
           set needs_attention = 'Refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' pending'
         where id = o.id;
      else
        update public.orders
           set needs_attention = 'Cancelled: ' || v_charge_name || ' equals paid total (Rs 0 refund)'
         where id = o.id;
      end if;
    end if;
  elsif p_status = 'dispatched' then
    perform public._assign_invoice(o.id);
  elsif p_status = 'delivered' and o.payment_method = 'cod' and o.payment_status <> 'paid' then
    insert into public.payments (order_id, provider, provider_payment_id, amount_inr, status, method)
    values (o.id, 'manual', 'cod-' || gen_random_uuid(), o.total_inr, 'captured', 'cod');
    update public.orders set payment_status = 'paid', paid_at = now() where id = o.id;
  end if;

  perform public._order_event(o.id, p_status,
    case p_status
      when 'confirmed' then 'Order confirmed'
      when 'ready_to_pack' then 'Ready to pack'
      when 'packed' then 'Order packed'
      when 'ready_to_dispatch' then 'Ready to dispatch'
      when 'processing' then 'Order is being packed'
      when 'dispatched' then 'Order dispatched'
      when 'delivered' then 'Order delivered'
      when 'cancelled' then 'Order cancelled'
      when 'return_requested' then 'Return requested'
      when 'refund_processing' then 'Refund in progress'
      when 'refunded' then 'Order refunded'
      else replace(p_status, '_', ' ') end, p_note);

  if p_notify then
    if p_status in ('packed', 'processing') then perform public._queue_order_email(o.id, 'order_processing');
    elsif p_status = 'delivered' then perform public._queue_order_email(o.id, 'order_delivered');
    elsif p_status = 'cancelled' then perform public._queue_order_email(o.id, 'order_cancelled', jsonb_build_object('note', p_note));
    end if;
  end if;
end $$;

revoke all on function public._set_order_status(uuid, text, text, boolean) from public, anon, authenticated;

-- 3. Strict Gate on Manual Shipment Assignment (admin_set_shipment):
--    Order MUST be 'ready_to_dispatch' (or already 'dispatched'/'processing') before adding tracking / assigning courier.
create or replace function public.admin_set_shipment(
  p_order_id uuid, p_carrier_id text default null, p_carrier_name text default null, p_tracking_number text default null,
  p_tracking_url text default null, p_status text default 'dispatched',
  p_eta_from date default null, p_eta_to date default null, p_note text default null,
  p_shipment_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare o public.orders; v_id uuid; v_tpl text; v_cname text; v_url text; sh public.shipments;
begin
  perform public.require_admin();
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.status not in ('ready_to_dispatch', 'processing', 'dispatched') then
    raise exception 'Mark order as "Ready to dispatch" before assigning a courier or shipment tracking (current: %).', replace(o.status, '_', ' ');
  end if;
  if p_status not in ('pending','dispatched','in_transit','out_for_delivery','delivered','failed','returned') then
    raise exception 'bad shipment status';
  end if;
  if p_status <> 'pending' and coalesce(trim(p_tracking_number), '') = '' and coalesce(trim(p_tracking_url), '') = '' then
    raise exception 'tracking number or link is required';
  end if;

  select name, tracking_url_template into v_cname, v_tpl from public.carriers where id = p_carrier_id;
  v_cname := coalesce(nullif(trim(p_carrier_name), ''), v_cname);
  v_url := coalesce(nullif(trim(p_tracking_url), ''),
                    case when v_tpl is not null and coalesce(trim(p_tracking_number), '') <> ''
                         then replace(v_tpl, '{tracking}', trim(p_tracking_number)) end);
  if v_url is not null and v_url !~* '^https?://' then raise exception 'tracking link must start with http(s)://'; end if;

  if p_shipment_id is null then
    insert into public.shipments (order_id, carrier_id, carrier_name, tracking_number, tracking_url, status,
                                  shipped_at, eta_from, eta_to, note)
    values (o.id, p_carrier_id, v_cname, nullif(trim(p_tracking_number), ''), v_url, p_status,
            case when p_status <> 'pending' then now() end, p_eta_from, p_eta_to, p_note)
    returning id into v_id;
  else
    update public.shipments set carrier_id = p_carrier_id, carrier_name = v_cname,
           tracking_number = nullif(trim(p_tracking_number), ''), tracking_url = v_url, status = p_status,
           shipped_at = coalesce(shipped_at, case when p_status <> 'pending' then now() end),
           delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
           eta_from = p_eta_from, eta_to = p_eta_to, note = p_note
     where id = p_shipment_id and order_id = o.id returning id into v_id;
    if v_id is null then raise exception 'shipment not found'; end if;
  end if;
  select * into sh from public.shipments where id = v_id;

  perform public._order_event(o.id, null,
    'Shipment ' || replace(p_status, '_', ' '),
    trim(coalesce(v_cname, '') || ' ' || coalesce(sh.tracking_number, '') || ' ' || coalesce(p_note, '')));

  if p_status in ('dispatched','in_transit','out_for_delivery') then
    if o.status in ('ready_to_dispatch','processing') then
      perform public._set_order_status(o.id, 'dispatched', null, false);
    end if;
    perform public._queue_order_email(o.id, 'order_shipped',
      jsonb_build_object('shipment', to_jsonb(sh)), o.id || ':shipped:' || v_id || ':' || coalesce(sh.tracking_number, ''));
  elsif p_status = 'delivered' then
    if o.status in ('ready_to_dispatch','processing') then
      perform public._set_order_status(o.id, 'dispatched', null, false);
    end if;
    if not exists (select 1 from public.shipments where order_id = o.id and status <> 'delivered') then
      perform public._set_order_status(o.id, 'delivered', null, true);
    end if;
  end if;
  return v_id;
end $$;

-- 4. Strict Gate on 3PL Booking (admin_upsert_3pl_shipment):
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
  if o.status not in ('ready_to_dispatch','processing','dispatched') then
    raise exception 'Mark order as "Ready to dispatch" before booking a 3PL courier (current: %).', replace(o.status, '_', ' ');
  end if;
  if coalesce(trim(p_tracking_number), '') = '' and coalesce(trim(p_tracking_url), '') = '' then
    raise exception 'AWB / tracking number is required';
  end if;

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

  if o.status in ('ready_to_dispatch', 'processing') then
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

-- 5. Sync auto-dispatch with ready_to_dispatch:
--    Background cron ONLY auto-assigns 3PL orders that are BOTH ready_to_dispatch AND past the cancel window.
create or replace function public._orders_fulfilment_before_trg()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plan record;
  v_is_activation boolean := false;
begin
  if new.status = 'cancelled' then
    new.auto_dispatch_state := 'none';
    new.auto_dispatch_eligible_at := null;
    new.auto_dispatch_error := null;
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_is_activation := (new.payment_method = 'cod' and new.status = 'placed')
                       or (new.payment_status = 'paid' and new.status = 'confirmed');
  else
    v_is_activation := (old.payment_status <> 'paid' and new.payment_status = 'paid')
                       or (old.status = 'payment_pending' and new.status in ('placed', 'confirmed'))
                       or (old.status <> 'ready_to_dispatch' and new.status = 'ready_to_dispatch');
  end if;

  if v_is_activation and new.auto_dispatch_state in ('none', 'waiting_window', 'ready') then
    select * into v_plan from public._compute_order_fulfilment_plan(new);
    new.auto_dispatch_eligible_at := v_plan.eligible_at;
    new.auto_dispatch_state := v_plan.next_state;
  end if;

  return new;
end $$;

create or replace function public.claim_due_auto_dispatch_orders(p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_plan record;
  v_out jsonb := '[]'::jsonb;
begin
  for o in
    select * from public.orders
     where status in ('ready_to_dispatch', 'processing')
       and auto_dispatch_state in ('waiting_window', 'ready')
       and fulfilment_mode <> 'manual'
       and not exists (select 1 from public.shipments sh where sh.order_id = orders.id and sh.status <> 'failed')
     order by coalesce(auto_dispatch_eligible_at, placed_at) asc
     limit greatest(1, least(p_limit, 25))
     for update skip locked
  loop
    select * into v_plan from public._compute_order_fulfilment_plan(o);
    if v_plan.effective_mode = 'manual' then
      update public.orders
         set auto_dispatch_state = 'skipped_manual',
             auto_dispatch_eligible_at = null
       where id = o.id;
      continue;
    end if;

    if coalesce(o.auto_dispatch_eligible_at, v_plan.eligible_at) <= now()
       and (o.auto_dispatch_state = 'ready' or v_plan.eligible_at <= now()) then
      update public.orders
         set auto_dispatch_state = 'ready'
       where id = o.id;

      v_out := v_out || jsonb_build_array(
        jsonb_build_object(
          'order', to_jsonb(o),
          'items', coalesce((select jsonb_agg(to_jsonb(i)) from public.order_items i where i.order_id = o.id), '[]'::jsonb)
        )
      );
    else
      update public.orders
         set auto_dispatch_eligible_at = v_plan.eligible_at,
             auto_dispatch_state = 'waiting_window'
       where id = o.id;
    end if;
  end loop;
  return v_out;
end $$;

create or replace function public.complete_auto_dispatch_order(
  p_order_id uuid,
  p_ok boolean,
  p_provider text default null,
  p_carrier_id text default null,
  p_carrier_name text default null,
  p_service_name text default null,
  p_tracking_number text default null,
  p_tracking_url text default null,
  p_provider_order_id text default null,
  p_provider_shipment_id text default null,
  p_label_url text default null,
  p_pickup_token text default null,
  p_shipping_cost_inr numeric default null,
  p_weight_grams int default null,
  p_length_cm numeric default null,
  p_breadth_cm numeric default null,
  p_height_cm numeric default null,
  p_eta_from date default null,
  p_eta_to date default null,
  p_raw jsonb default null,
  p_error text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  sh public.shipments;
  v_cid text;
  v_cname text;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.status not in ('ready_to_dispatch', 'processing') then return; end if;

  if not p_ok then
    update public.orders
       set auto_dispatch_state = 'failed',
           auto_dispatch_error = left(coalesce(p_error, 'Auto-3PL assignment failed'), 400),
           needs_attention = 'Auto-3PL failed: ' || left(coalesce(p_error, 'check logistics'), 180)
     where id = o.id;
    insert into public.admin_notifications (order_id, kind, title, body, action_href)
    values (o.id, 'auto_failed', 'Auto-3PL failed for ' || o.order_number, left(coalesce(p_error, 'Check 3PL keys or switch to Manual'), 300), '/admin/orders/' || o.id);
    return;
  end if;

  select id, name into v_cid, v_cname from public.carriers where id = coalesce(nullif(trim(p_carrier_id), ''), p_provider);
  v_cname := coalesce(nullif(trim(p_carrier_name), ''), v_cname, initcap(replace(coalesce(p_provider, '3pl'), '_', ' ')));

  insert into public.shipments (
    order_id, carrier_id, carrier_name, tracking_number, tracking_url, status,
    shipped_at, eta_from, eta_to, note,
    provider, provider_order_id, provider_shipment_id, service_name,
    label_url, pickup_token, pickup_scheduled_at, shipping_cost_inr,
    weight_grams, length_cm, breadth_cm, height_cm, last_tracked_at, provider_payload
  )
  values (
    o.id, v_cid, v_cname, nullif(trim(p_tracking_number), ''), p_tracking_url, 'dispatched',
    now(), p_eta_from, p_eta_to, 'Auto-dispatched via 3PL API',
    coalesce(p_provider, 'shiprocket'), p_provider_order_id, p_provider_shipment_id, p_service_name,
    p_label_url, p_pickup_token, case when p_pickup_token is not null then now() else null end, p_shipping_cost_inr,
    p_weight_grams, p_length_cm, p_breadth_cm, p_height_cm, now(), p_raw
  )
  returning * into sh;

  update public.orders
     set auto_dispatch_state = 'assigned',
         auto_dispatch_error = null,
         needs_attention = null
   where id = o.id;

  perform public._order_event(
    o.id,
    null,
    'Auto-dispatched via ' || v_cname,
    'AWB: ' || coalesce(sh.tracking_number, '—'),
    true
  );

  perform public._set_order_status(o.id, 'dispatched', null, false);
  perform public._queue_order_email(
    o.id,
    'order_shipped',
    jsonb_build_object('shipment', to_jsonb(sh) - 'provider_payload'),
    o.id || ':shipped:' || sh.id || ':' || coalesce(sh.tracking_number, '')
  );

  insert into public.admin_notifications (order_id, kind, title, body, action_href)
  values (
    o.id,
    'auto_assigned',
    'Auto-3PL booked ' || o.order_number,
    v_cname || ' · AWB: ' || coalesce(sh.tracking_number, '—'),
    '/admin/orders/' || o.id
  );
end $$;

create or replace function public.kick_auto_dispatch()
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url from public.app_config where key = 'edge_base_url';
  select value into v_secret from public.app_config where key = 'job_secret';
  if v_url is not null and v_secret is not null and to_regnamespace('net') is not null
     and exists (
       select 1 from public.orders
        where status in ('ready_to_dispatch', 'processing')
          and auto_dispatch_state in ('waiting_window', 'ready')
          and fulfilment_mode <> 'manual'
          and coalesce(auto_dispatch_eligible_at, placed_at) <= now()
     )
     and public._rate_ok('auto-dispatch-kick', 1, 15) then
    perform net.http_post(
      url := v_url || '/auto-dispatch',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-secret', v_secret),
      body := '{}'::jsonb);
  end if;
end $$;

-- 6. Allow customer self-cancel before packing finishes (ready_to_pack allowed within cancel window; blocked once packed/ready_to_dispatch/dispatched)
create or replace function public.cancel_own_order(
  p_order_id uuid,
  p_guest_token text default null,
  p_reason text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_pol jsonb;
  v_enabled boolean := true;
  v_win_mins int := 0;
  v_elapsed_mins numeric := 0;
begin
  o := public._order_for_actor(p_order_id, p_guest_token);
  if o.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if o.status not in ('placed','payment_pending','payment_failed','confirmed','ready_to_pack') then
    return jsonb_build_object(
      'ok', false,
      'error', 'too_late',
      'message', 'This order is already packed or dispatched and can no longer be cancelled online. Please contact us.'
    );
  end if;

  select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';
  if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
    v_enabled := coalesce((v_pol->>'customerCancelEnabled')::boolean, true);
    v_win_mins := greatest(0, coalesce((v_pol->>'cancelWindowMinutes')::int, 0));
  end if;

  if not v_enabled then
    return jsonb_build_object(
      'ok', false,
      'error', 'cancel_disabled',
      'message', 'Online order cancellation is currently disabled. Please contact Plusmark support.'
    );
  end if;

  if v_win_mins > 0 then
    v_elapsed_mins := extract(epoch from (now() - o.placed_at)) / 60.0;
    if v_elapsed_mins > v_win_mins then
      return jsonb_build_object(
        'ok', false,
        'error', 'window_expired',
        'message', 'The online cancellation window has closed. Please contact Plusmark support for assistance.'
      );
    end if;
  end if;

  perform public._set_order_status(
    o.id,
    'cancelled',
    'Cancelled by customer' || coalesce(': ' || left(p_reason, 300), ''),
    true
  );
  return jsonb_build_object('ok', true);
end $$;

-- 7. Include packing & ready_to_dispatch stages in Admin sidebar/dashboard badge counts
create or replace function public.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  perform public.require_admin();
  return jsonb_build_object(
    'orders_today', (select count(*) from public.orders where placed_at >= v_today and status not in ('cancelled','payment_pending','payment_failed')),
    'revenue_today_inr', (select coalesce(sum(total_inr), 0) from public.orders where placed_at >= v_today and status not in ('cancelled','payment_pending','payment_failed','placed')),
    'to_ship', (select count(*) from public.orders where status in ('confirmed','ready_to_pack','packed','ready_to_dispatch','processing')),
    'ready_to_dispatch', (select count(*) from public.orders where status in ('ready_to_dispatch')),
    'in_transit', (select count(*) from public.orders where status = 'dispatched'),
    'awaiting_payment', (select count(*) from public.orders where status = 'payment_pending'),
    'needs_attention', (select count(*) from public.orders where needs_attention is not null),
    'open_returns', (select count(*) from public.returns where status in ('requested','approved','pickup_scheduled','received')),
    'pending_refunds', (select count(*) from public.refunds where status in ('pending','failed')),
    'low_stock_variants', (select count(*) from public.product_variants v join public.products p on p.id = v.product_id
        where p.deleted_at is null and v.track_inventory and v.available
          and v.stock <= coalesce(v.low_stock_threshold, (select low_stock_default from public.store_settings))),
    'emails_failed', (select count(*) from public.email_outbox where status = 'failed'));
end $$;
