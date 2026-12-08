-- =====================================================================
-- Part 23: Order Fulfilment Mode (Manual vs Auto-3PL after Cancel Window)
--          + Instant Admin New-Order Notifications & Auto-Dispatch Cron
-- =====================================================================

-- 1. Per-order fulfilment control & auto-dispatch state on public.orders
alter table public.orders
  add column if not exists fulfilment_mode text not null default 'inherit'
    check (fulfilment_mode in ('inherit', 'manual', 'auto_api')),
  add column if not exists auto_dispatch_eligible_at timestamptz,
  add column if not exists auto_dispatch_state text not null default 'none'
    check (auto_dispatch_state in ('none', 'waiting_window', 'ready', 'assigned', 'skipped_manual', 'failed')),
  add column if not exists auto_dispatch_error text;

create index if not exists orders_auto_dispatch_due_idx
  on public.orders (auto_dispatch_state, auto_dispatch_eligible_at)
  where auto_dispatch_state in ('waiting_window', 'ready');

-- 2. In-Admin notifications bell / alert feed (strictly admin RLS)
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  kind text not null check (kind in ('new_order', 'auto_assigned', 'auto_failed', 'order_cancelled')),
  title text not null,
  body text,
  action_href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_notifications_unread_idx
  on public.admin_notifications (read_at, created_at desc);

alter table public.admin_notifications enable row level security;
revoke all on public.admin_notifications from anon, authenticated;
grant select, update, delete on public.admin_notifications to authenticated;

drop policy if exists admin_notifications_admin on public.admin_notifications;
create policy admin_notifications_admin on public.admin_notifications
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Compute effective mode & auto-dispatch eligibility timestamp from settings
create or replace function public._compute_order_fulfilment_plan(p_order public.orders)
returns table (
  effective_mode text,
  delay_minutes int,
  eligible_at timestamptz,
  next_state text
) language plpgsql stable security definer set search_path = public as $$
declare
  v_log jsonb;
  v_pol jsonb;
  v_default_mode text := 'auto_after_cancel_window';
  v_use_cancel_win boolean := true;
  v_custom_delay int := 60;
  v_cust_cancel_enabled boolean := true;
  v_cancel_mins int := 0;
  v_free_mins int := 0;
  v_delay int := 0;
  v_anchor timestamptz;
begin
  select value into v_log from public.site_content where key = 'logistics_settings';
  select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';

  if v_log is not null and jsonb_typeof(v_log) = 'object' then
    v_default_mode := coalesce(nullif(trim(v_log->>'defaultFulfilmentMode'), ''), 'auto_after_cancel_window');
    v_use_cancel_win := coalesce((v_log->>'useCancelWindowForAutoDispatch')::boolean, true);
    v_custom_delay := greatest(0, coalesce((v_log->>'autoDispatchDelayMinutes')::int, 60));
  end if;

  if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
    v_cust_cancel_enabled := coalesce((v_pol->>'customerCancelEnabled')::boolean, true);
    v_cancel_mins := greatest(0, coalesce((v_pol->>'cancelWindowMinutes')::int, 0));
    v_free_mins := greatest(0, coalesce((v_pol->>'freeWindowMinutes')::int, 0));
  end if;

  if p_order.fulfilment_mode = 'manual' or (p_order.fulfilment_mode = 'inherit' and v_default_mode = 'manual') then
    return query select 'manual'::text, 0, null::timestamptz, 'skipped_manual'::text;
    return;
  end if;

  if p_order.fulfilment_mode = 'inherit' and v_default_mode = 'auto_immediate' then
    v_delay := 0;
  elsif v_use_cancel_win then
    if v_cust_cancel_enabled and greatest(v_cancel_mins, v_free_mins) > 0 then
      v_delay := greatest(v_cancel_mins, v_free_mins);
    elsif v_free_mins > 0 then
      v_delay := v_free_mins;
    else
      v_delay := v_custom_delay;
    end if;
  else
    v_delay := v_custom_delay;
  end if;

  v_anchor := coalesce(p_order.paid_at, p_order.placed_at, now());
  eligible_at := v_anchor + make_interval(mins => v_delay);
  effective_mode := 'auto_api';
  delay_minutes := v_delay;
  next_state := case when eligible_at > now() then 'waiting_window' else 'ready' end;
  return next;
end $$;

revoke all on function public._compute_order_fulfilment_plan(public.orders) from public, anon, authenticated;

-- 4. Trigger: schedule auto-dispatch ONLY after cancel window (never immediate by default),
--    cancel auto-dispatch if order cancelled, and mark assigned on shipment insert.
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
                       or (old.status = 'payment_pending' and new.status in ('placed', 'confirmed'));
  end if;

  if v_is_activation and new.auto_dispatch_state = 'none' then
    select * into v_plan from public._compute_order_fulfilment_plan(new);
    new.auto_dispatch_eligible_at := v_plan.eligible_at;
    new.auto_dispatch_state := v_plan.next_state;
  end if;

  return new;
end $$;

drop trigger if exists orders_fulfilment_before_trg on public.orders;
create trigger orders_fulfilment_before_trg
  before insert or update on public.orders
  for each row execute function public._orders_fulfilment_before_trg();

create or replace function public._orders_notify_after_trg()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_log jsonb;
  v_notify boolean := true;
  v_extra_raw text := '';
  v_seller text;
  v_addr text;
  v_activated boolean := false;
  v_msg text;
begin
  select value into v_log from public.site_content where key = 'logistics_settings';
  if v_log is not null and jsonb_typeof(v_log) = 'object' then
    v_notify := coalesce((v_log->>'notifyAdminOnNewOrder')::boolean, true);
    v_extra_raw := coalesce(v_log->>'adminNotifyEmails', '');
  end if;

  if tg_op = 'INSERT' then
    v_activated := (new.payment_method = 'cod' and new.status = 'placed')
                   or (new.payment_status = 'paid' and new.status = 'confirmed');
  else
    v_activated := (old.payment_status <> 'paid' and new.payment_status = 'paid' and new.status <> 'cancelled');
  end if;

  if v_activated and v_notify then
    v_msg := coalesce(new.customer_name, new.email) || ' · ₹' || trim(to_char(new.total_inr, 'FM999999990.00')) ||
             ' (' || upper(new.payment_method) || ') — ' ||
             case
               when new.auto_dispatch_state = 'skipped_manual' then 'Manual processing selected'
               when new.auto_dispatch_eligible_at is not null and new.auto_dispatch_eligible_at > now() then
                 'Waiting for cancel window before auto-3PL (' || to_char(new.auto_dispatch_eligible_at at time zone 'Asia/Kolkata', 'HH12:MI AM') || ' IST)'
               else 'Ready for 3PL / dispatch review'
             end;

    insert into public.admin_notifications (order_id, kind, title, body, action_href)
    values (new.id, 'new_order', 'New order ' || new.order_number, v_msg, '/admin/orders/' || new.id);

    -- Also send extra configured admin notification emails beyond store_settings.seller_email
    select seller_email into v_seller from public.store_settings;
    if trim(v_extra_raw) <> '' then
      for v_addr in
        select distinct lower(trim(x))
          from unnest(string_to_array(v_extra_raw, ',')) as x
         where trim(x) <> ''
           and lower(trim(x)) <> lower(coalesce(v_seller, ''))
      loop
        insert into public.email_outbox (to_email, template, subject, payload, order_id, dedupe_key)
        values (
          v_addr,
          'admin_new_order',
          public._email_subject('admin_new_order', new.order_number),
          public._order_email_payload(new.id) || jsonb_build_object(
            'extra',
            jsonb_build_object(
              'auto_dispatch_state', new.auto_dispatch_state,
              'auto_dispatch_eligible_at', new.auto_dispatch_eligible_at
            )
          ),
          new.id,
          new.id || ':admin_new_order:' || v_addr
        )
        on conflict (dedupe_key) do nothing;
      end loop;
    end if;
  elsif tg_op = 'UPDATE' and old.status <> 'cancelled' and new.status = 'cancelled' then
    insert into public.admin_notifications (order_id, kind, title, body, action_href)
    values (
      new.id,
      'order_cancelled',
      'Order ' || new.order_number || ' cancelled',
      'Customer/Admin cancelled order — auto-3PL dispatch stopped.',
      '/admin/orders/' || new.id
    );
  end if;

  return null;
end $$;

drop trigger if exists orders_notify_after_trg on public.orders;
create trigger orders_notify_after_trg
  after insert or update on public.orders
  for each row execute function public._orders_notify_after_trg();

create or replace function public._shipments_mark_assigned_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.orders
     set auto_dispatch_state = 'assigned',
         auto_dispatch_error = null
   where id = new.order_id
     and status not in ('cancelled');
  return null;
end $$;

drop trigger if exists shipments_mark_assigned_trg on public.shipments;
create trigger shipments_mark_assigned_trg
  after insert on public.shipments
  for each row execute function public._shipments_mark_assigned_trg();

-- 5. Admin RPC to switch per-order Manual vs Auto-API (or dispatch immediately)
create or replace function public.admin_set_order_fulfilment(
  p_order_id uuid,
  p_mode text,
  p_assign_now boolean default false
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_plan record;
begin
  perform public.require_admin();
  if p_mode not in ('inherit', 'manual', 'auto_api') then
    raise exception 'invalid fulfilment mode %', p_mode;
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;

  o.fulfilment_mode := p_mode;
  select * into v_plan from public._compute_order_fulfilment_plan(o);

  if p_mode = 'manual' or v_plan.effective_mode = 'manual' then
    update public.orders
       set fulfilment_mode = p_mode,
           auto_dispatch_state = 'skipped_manual',
           auto_dispatch_eligible_at = null,
           auto_dispatch_error = null
     where id = o.id
     returning * into o;

    perform public._order_event(o.id, null, 'Fulfilment set to Manual processing', 'Admin chose manual courier/dispatch handling', false);
  else
    update public.orders
       set fulfilment_mode = p_mode,
           auto_dispatch_eligible_at = case when p_assign_now then now() else v_plan.eligible_at end,
           auto_dispatch_state = case when exists (select 1 from public.shipments where order_id = o.id) then 'assigned'
                                      when p_assign_now or v_plan.eligible_at <= now() then 'ready'
                                      else 'waiting_window' end,
           auto_dispatch_error = null
     where id = o.id
     returning * into o;

    perform public._order_event(
      o.id,
      null,
      'Fulfilment set to Auto 3PL API',
      case when p_assign_now then 'Marked ready for immediate 3PL assignment'
           else 'Scheduled after cancellation period (' || v_plan.delay_minutes || 'm)' end,
      false
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'fulfilment_mode', o.fulfilment_mode,
    'auto_dispatch_state', o.auto_dispatch_state,
    'auto_dispatch_eligible_at', o.auto_dispatch_eligible_at
  );
end $$;

revoke execute on function public.admin_set_order_fulfilment(uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_order_fulfilment(uuid, text, boolean) to authenticated, service_role;

-- 6. Mark notifications read RPC
create or replace function public.admin_mark_notifications_read(p_ids uuid[] default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_ids is null then
    update public.admin_notifications set read_at = now() where read_at is null;
  else
    update public.admin_notifications set read_at = now() where id = any (p_ids) and read_at is null;
  end if;
end $$;

revoke execute on function public.admin_mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.admin_mark_notifications_read(uuid[]) to authenticated, service_role;

-- 7. Service-role helper for auto-dispatch Edge Function & cron
create or replace function public.claim_due_auto_dispatch_orders(p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_plan record;
  v_out jsonb := '[]'::jsonb;
begin
  for o in
    select * from public.orders
     where status in ('placed', 'confirmed', 'processing')
       and auto_dispatch_state in ('waiting_window', 'ready')
       and fulfilment_mode <> 'manual'
       and not exists (select 1 from public.shipments sh where sh.order_id = orders.id and sh.status <> 'failed')
     order by coalesce(auto_dispatch_eligible_at, placed_at) asc
     limit greatest(1, least(p_limit, 25))
     for update skip locked
  loop
    -- Re-evaluate against latest Admin settings before dispatching
    select * into v_plan from public._compute_order_fulfilment_plan(o);
    if v_plan.effective_mode = 'manual' then
      update public.orders
         set auto_dispatch_state = 'skipped_manual',
             auto_dispatch_eligible_at = null
       where id = o.id;
      continue;
    end if;

    -- Respect manual "Assign Now" override OR check if computed cancel window has passed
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
      -- Window was extended in settings; update eligible_at cleanly
      update public.orders
         set auto_dispatch_eligible_at = v_plan.eligible_at,
             auto_dispatch_state = 'waiting_window'
       where id = o.id;
    end if;
  end loop;
  return v_out;
end $$;

revoke all on function public.claim_due_auto_dispatch_orders(int) from public, anon, authenticated;
grant execute on function public.claim_due_auto_dispatch_orders(int) to service_role;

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
  if not found or o.status in ('cancelled', 'delivered') then return; end if;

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

  -- Advance placed COD orders through confirmed automatically
  if o.status = 'placed' then
    perform public._set_order_status(o.id, 'confirmed', 'Auto-confirmed after cancellation window', false);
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
    now(), p_eta_from, p_eta_to, 'Auto-dispatched via 3PL API after cancellation period',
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
    'AWB: ' || coalesce(sh.tracking_number, '—') || ' (assigned after cancellation window)',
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

revoke all on function public.complete_auto_dispatch_order(
  uuid, boolean, text, text, text, text, text, text, text, text, text, text,
  numeric, int, numeric, numeric, numeric, date, date, jsonb, text
) from public, anon, authenticated;
grant execute on function public.complete_auto_dispatch_order(
  uuid, boolean, text, text, text, text, text, text, text, text, text, text,
  numeric, int, numeric, numeric, numeric, date, date, jsonb, text
) to service_role;

-- 8. Update admin_list_orders to expose fulfilment_mode & auto_dispatch_* columns + filter
create or replace function public.admin_list_orders(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_status text[]; v_pstatus text[]; v_from timestamptz; v_to timestamptz;
  v_search text; v_limit int; v_offset int; v_sort text; v_dir text; v_result jsonb;
begin
  perform public.require_admin();
  v_status := case when f ? 'status' then array(select jsonb_array_elements_text(
      case when jsonb_typeof(f->'status') = 'array' then f->'status' else jsonb_build_array(f->'status') end)) end;
  v_pstatus := case when f ? 'payment_status' then array(select jsonb_array_elements_text(
      case when jsonb_typeof(f->'payment_status') = 'array' then f->'payment_status' else jsonb_build_array(f->'payment_status') end)) end;
  v_from := nullif(f->>'date_from','')::timestamptz;
  v_to := nullif(f->>'date_to','')::timestamptz;
  v_search := nullif(trim(f->>'search'), '');
  v_limit := least(greatest(coalesce((f->>'limit')::int, 50), 1), 200);
  v_offset := greatest(coalesce((f->>'offset')::int, 0), 0);
  v_sort := case when f->>'sort' in ('placed_at','total_inr','order_number','status') then f->>'sort' else 'placed_at' end;
  v_dir := case when lower(f->>'dir') = 'asc' then 'asc' else 'desc' end;

  with filtered as (
    select o.* from public.orders o
     where (v_status is null or o.status = any (v_status))
       and (v_pstatus is null or o.payment_status = any (v_pstatus))
       and (f->>'payment_method' is null or o.payment_method = f->>'payment_method')
       and (f->>'fulfilment_mode' is null or o.fulfilment_mode = f->>'fulfilment_mode')
       and (f->>'auto_dispatch_state' is null or o.auto_dispatch_state = f->>'auto_dispatch_state')
       and (v_from is null or o.placed_at >= v_from)
       and (v_to is null or o.placed_at < v_to)
       and (f->>'min_total' is null or o.total_inr >= (f->>'min_total')::numeric)
       and (f->>'max_total' is null or o.total_inr <= (f->>'max_total')::numeric)
       and (f->>'state' is null or lower(o.shipping_address->>'state') = lower(f->>'state'))
       and (f->>'city' is null or lower(o.shipping_address->>'city') = lower(f->>'city'))
       and (f->>'pincode' is null or o.shipping_address->>'pincode' = f->>'pincode')
       and (f->>'coupon' is null or upper(o.coupon_code) = upper(f->>'coupon'))
       and (f->>'has_coupon' is null or ((o.coupon_id is not null) = (f->>'has_coupon')::boolean))
       and (f->>'needs_attention' is null or ((o.needs_attention is not null) = (f->>'needs_attention')::boolean))
       and (f->>'user_id' is null or o.user_id = (f->>'user_id')::uuid)
       and (f->>'customer_type' is null
            or (f->>'customer_type' = 'guest' and o.user_id is null)
            or (f->>'customer_type' = 'registered' and o.user_id is not null))
       and (f->>'shipment_status' is null or exists (select 1 from public.shipments sh where sh.order_id = o.id and sh.status = f->>'shipment_status'))
       and (f->>'no_tracking' is null or ((not exists (select 1 from public.shipments sh where sh.order_id = o.id)) = (f->>'no_tracking')::boolean))
       and (f->>'has_return' is null or ((exists (select 1 from public.returns rt where rt.order_id = o.id)) = (f->>'has_return')::boolean))
       and (f->>'product_id' is null or exists (select 1 from public.order_items oi where oi.order_id = o.id and oi.product_id = (f->>'product_id')::uuid))
       and (v_search is null
            or o.order_number ilike '%' || v_search || '%' or o.email ilike '%' || v_search || '%'
            or (regexp_replace(v_search, '\D', '', 'g') <> '' and o.phone like '%' || regexp_replace(v_search, '\D', '', 'g') || '%')
            or o.customer_name ilike '%' || v_search || '%' or o.invoice_number ilike '%' || v_search || '%'
            or exists (select 1 from public.shipments sh where sh.order_id = o.id and sh.tracking_number ilike '%' || v_search || '%')
            or exists (select 1 from public.payments pm where pm.order_id = o.id and pm.provider_payment_id = v_search))
  ), page as (
    select t.*, row_number() over (order by
        case when v_sort = 'placed_at' and v_dir = 'desc' then t.placed_at end desc,
        case when v_sort = 'placed_at' and v_dir = 'asc' then t.placed_at end asc,
        case when v_sort = 'total_inr' and v_dir = 'desc' then t.total_inr end desc,
        case when v_sort = 'total_inr' and v_dir = 'asc' then t.total_inr end asc,
        case when v_sort = 'order_number' and v_dir = 'desc' then t.order_number end desc,
        case when v_sort = 'order_number' and v_dir = 'asc' then t.order_number end asc,
        t.id) as rn
      from filtered t order by rn offset v_offset limit v_limit
  )
  select jsonb_build_object('total', (select count(*) from filtered), 'limit', v_limit, 'offset', v_offset,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'order_number', t.order_number, 'placed_at', t.placed_at, 'status', t.status,
        'payment_status', t.payment_status, 'payment_method', t.payment_method, 'email', t.email, 'phone', t.phone,
        'customer_name', t.customer_name, 'total_inr', t.total_inr, 'discount_inr', t.discount_inr,
        'coupon_code', t.coupon_code, 'state', t.shipping_address->>'state', 'city', t.shipping_address->>'city',
        'needs_attention', t.needs_attention, 'invoice_number', t.invoice_number, 'is_guest', t.user_id is null,
        'fulfilment_mode', t.fulfilment_mode,
        'auto_dispatch_eligible_at', t.auto_dispatch_eligible_at,
        'auto_dispatch_state', t.auto_dispatch_state,
        'auto_dispatch_error', t.auto_dispatch_error,
        'units', (select coalesce(sum(i.quantity), 0) from public.order_items i where i.order_id = t.id),
        'items', (select string_agg(i.name, ', ' order by i.name) from public.order_items i where i.order_id = t.id),
        'shipments', (select jsonb_agg(jsonb_build_object('carrier', sh.carrier_name, 'tracking', sh.tracking_number,
                        'url', sh.tracking_url, 'status', sh.status)) from public.shipments sh where sh.order_id = t.id))
      order by t.rn) from page t), '[]'::jsonb))
  into v_result;
  return v_result;
end $$;

-- 9. Cron trigger for scheduled auto-dispatch after customer cancellation window
create or replace function public.kick_auto_dispatch()
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  select value into v_url from public.app_config where key = 'edge_base_url';
  select value into v_secret from public.app_config where key = 'job_secret';
  if v_url is not null and v_secret is not null and to_regnamespace('net') is not null
     and exists (
       select 1 from public.orders
        where status in ('placed', 'confirmed', 'processing')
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

revoke all on function public.kick_auto_dispatch() from public, anon, authenticated;
grant execute on function public.kick_auto_dispatch() to service_role;

do $$
begin
  perform cron.schedule('plusmark-auto-dispatch', '* * * * *', 'select public.kick_auto_dispatch()');
exception when others then raise notice 'pg_cron unavailable: %', sqlerrm;
end $$;
