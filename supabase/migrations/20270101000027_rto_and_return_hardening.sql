-- =====================================================================
-- Part 27: Post-Dispatch Cancellation Charges + On-The-Way Courier RTO
--   - Tracks RTO requests on public.shipments (rto_requested_at, rto_reason, rto_provider_status)
--   - Allows dispatched -> cancelled in _set_order_status & cancel_own_order
--     when allowCancelAfterDispatch = true
--   - Enforces postDispatchChargeInr / postDispatchChargeName with optional
--     respectFreeWindowAfterDispatch grace window
--   - Protects physical inventory on in-transit cancellation until RTO parcel returns
--   - Adds _mark_shipment_rto, admin_mark_shipment_rto, and admin_confirm_rto_restock
-- =====================================================================

alter table public.shipments
  add column if not exists rto_requested_at timestamptz,
  add column if not exists rto_reason text,
  add column if not exists rto_provider_status text;

create or replace function public._set_order_status(p_order uuid, p_status text, p_note text, p_notify boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_old_status text;
  v_ok boolean;
  v_amt numeric;
  v_refundable numeric;
  v_fee numeric := 0;
  v_pol jsonb;
  v_enabled boolean := false;
  v_charge_name text := 'Cancellation & Handling Charge';
  v_charge_inr numeric := 0;
  v_window_mins int := 60;
  v_post_charge_inr numeric := 0;
  v_post_charge_name text := 'RTO & Dispatch Cancellation Charge';
  v_respect_free_after_dispatch boolean := false;
  v_is_post_dispatch boolean := false;
  v_within_free boolean := false;
  v_has_active_shipment boolean := false;
  v_elapsed_mins numeric := 0;
  v_reason text := 'Order cancelled';
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.status = p_status then return; end if;

  v_old_status := o.status;

  v_ok := case v_old_status
    when 'placed' then p_status in ('confirmed','ready_to_pack','packed','ready_to_dispatch','cancelled')
    when 'payment_pending' then p_status in ('cancelled')
    when 'payment_failed' then p_status in ('cancelled')
    when 'confirmed' then p_status in ('ready_to_pack','packed','ready_to_dispatch','processing','cancelled')
    when 'ready_to_pack' then p_status in ('packed','ready_to_dispatch','cancelled')
    when 'packed' then p_status in ('ready_to_dispatch','cancelled')
    when 'processing' then p_status in ('packed','ready_to_dispatch','dispatched','cancelled')
    when 'ready_to_dispatch' then p_status in ('dispatched','cancelled')
    when 'dispatched' then p_status in ('delivered','cancelled')
    when 'delivered' then p_status in ('return_requested')
    when 'return_requested' then p_status in ('delivered','refund_processing')
    when 'refund_processing' then p_status in ('refunded','delivered')
    else false end;

  if not v_ok then
    raise exception 'Cannot move order from % to %', replace(v_old_status, '_', ' '), replace(p_status, '_', ' ');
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
    select exists (
      select 1 from public.shipments where order_id = o.id and status not in ('delivered', 'failed', 'returned')
    ) into v_has_active_shipment;

    v_is_post_dispatch := v_old_status in ('packed', 'ready_to_dispatch', 'processing', 'dispatched');

    -- Only release warehouse stock immediately if parcel has not already been handed to courier in transit
    if v_old_status <> 'dispatched' then
      perform public._order_release_stock(o.id, 'sale_cancelled');
    elsif v_has_active_shipment then
      update public.shipments
         set rto_requested_at = coalesce(rto_requested_at, now()),
             rto_reason = coalesce(nullif(trim(p_note), ''), 'Cancelled in transit — RTO requested')
       where order_id = o.id
         and status not in ('delivered', 'failed', 'returned');
    end if;

    select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';
    if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
      v_enabled := coalesce((v_pol->>'enabled')::boolean, false);
      v_charge_name := coalesce(nullif(trim(v_pol->>'chargeName'), ''), 'Cancellation & Handling Charge');
      v_charge_inr := greatest(0, coalesce((v_pol->>'chargeInr')::numeric, 0));
      v_window_mins := greatest(0, coalesce((v_pol->>'freeWindowMinutes')::int, 60));
      v_post_charge_inr := greatest(0, coalesce((v_pol->>'postDispatchChargeInr')::numeric, 0));
      v_post_charge_name := coalesce(nullif(trim(v_pol->>'postDispatchChargeName'), ''), 'RTO & Dispatch Cancellation Charge');
      v_respect_free_after_dispatch := coalesce((v_pol->>'respectFreeWindowAfterDispatch')::boolean, false);
    end if;

    v_elapsed_mins := extract(epoch from (now() - coalesce(o.paid_at, o.placed_at))) / 60.0;
    v_within_free := (v_window_mins > 0 and v_elapsed_mins <= v_window_mins);

    if o.payment_status in ('paid','partially_refunded') and o.total_inr - o.refunded_inr > 0
       and not exists (select 1 from public.refunds where order_id = o.id and status in ('pending','processed')) then
      v_refundable := round(o.total_inr - o.refunded_inr, 2);

      if v_is_post_dispatch then
        if v_post_charge_inr > 0 then
          v_fee := v_post_charge_inr;
          v_charge_name := v_post_charge_name;
        elsif v_enabled and v_charge_inr > 0 then
          v_fee := v_charge_inr;
        else
          v_fee := 0;
        end if;
        if v_respect_free_after_dispatch and v_within_free then
          v_fee := 0;
        end if;
      else
        if v_enabled and v_charge_inr > 0 and not v_within_free then
          v_fee := v_charge_inr;
        else
          v_fee := 0;
        end if;
      end if;

      v_fee := least(round(v_fee, 2), v_refundable);
      v_amt := greatest(0, round(v_refundable - v_fee, 2));
      v_reason := case
        when v_fee > 0 then 'Order cancelled - ' || v_charge_name || ': Rs ' || trim(to_char(v_fee, 'FM999999990.00'))
        else 'Order cancelled (Full refund)'
      end;

      if v_amt > 0 then
        insert into public.refunds (order_id, payment_id, amount_inr, reason, created_by)
        values (o.id, (select id from public.payments where order_id = o.id and status in ('captured','partially_refunded') order by created_at limit 1),
                v_amt, v_reason, auth.uid());
        update public.orders
           set needs_attention = case
             when v_has_active_shipment then 'RTO courier cancel needed · Refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' pending'
             else 'Refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' pending'
           end
         where id = o.id;
      else
        update public.orders
           set needs_attention = case
             when v_has_active_shipment then 'RTO courier cancel needed · ' || v_charge_name || ' equals paid total'
             else 'Cancelled: ' || v_charge_name || ' equals paid total (Rs 0 refund)'
           end
         where id = o.id;
      end if;
    elsif v_has_active_shipment then
      update public.orders
         set needs_attention = 'On-the-way order cancelled — send RTO signal to courier'
       where id = o.id;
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
      when 'cancelled' then case when v_has_active_shipment then 'Order cancelled (RTO requested)' else 'Order cancelled' end
      when 'return_requested' then 'Return requested'
      when 'refund_processing' then 'Refund in progress'
      when 'refunded' then 'Order refunded'
      else replace(p_status, '_', ' ') end, p_note);

  if p_notify then
    if p_status in ('packed', 'processing') then
      perform public._queue_order_email(o.id, 'order_processing');
    elsif p_status = 'delivered' then
      perform public._queue_order_email(o.id, 'order_delivered');
    elsif p_status = 'cancelled' then
      perform public._queue_order_email(
        o.id,
        'order_cancelled',
        jsonb_strip_nulls(jsonb_build_object(
          'note', p_note,
          'refund_amount', v_amt,
          'deduction_amount', case when v_fee > 0 then v_fee else null end,
          'charge_name', case when v_fee > 0 then v_charge_name else null end,
          'rto_requested', case when v_has_active_shipment then true else null end
        ))
      );
    end if;
  end if;
end $$;

revoke all on function public._set_order_status(uuid, text, text, boolean) from public, anon, authenticated;

-- Allow customer cancel post-dispatch (when allowCancelAfterDispatch = true) & report active shipment flag for RTO signal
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
  v_allow_after_dispatch boolean := true;
  v_win_mins int := 0;
  v_elapsed_mins numeric := 0;
  v_is_post_dispatch boolean := false;
  v_has_shipment boolean := false;
begin
  o := public._order_for_actor(p_order_id, p_guest_token);
  if o.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if o.status not in ('placed','payment_pending','payment_failed','confirmed','ready_to_pack','packed','ready_to_dispatch','processing','dispatched') then
    return jsonb_build_object(
      'ok', false,
      'error', 'too_late',
      'message', 'Delivered or closed orders cannot be cancelled online. Request a return instead.'
    );
  end if;

  select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';
  if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
    v_enabled := coalesce((v_pol->>'customerCancelEnabled')::boolean, true);
    v_allow_after_dispatch := coalesce((v_pol->>'allowCancelAfterDispatch')::boolean, true);
    v_win_mins := greatest(0, coalesce((v_pol->>'cancelWindowMinutes')::int, 0));
  end if;

  if not v_enabled then
    return jsonb_build_object(
      'ok', false,
      'error', 'cancel_disabled',
      'message', 'Online order cancellation is currently disabled. Please contact Plusmark support.'
    );
  end if;

  v_is_post_dispatch := o.status in ('packed','ready_to_dispatch','processing','dispatched');

  if v_is_post_dispatch and not v_allow_after_dispatch then
    return jsonb_build_object(
      'ok', false,
      'error', 'too_late',
      'message', 'This order is already packed or dispatched and can no longer be cancelled online. Please contact us.'
    );
  end if;

  if not v_is_post_dispatch and v_win_mins > 0 then
    v_elapsed_mins := extract(epoch from (now() - o.placed_at)) / 60.0;
    if v_elapsed_mins > v_win_mins then
      return jsonb_build_object(
        'ok', false,
        'error', 'window_expired',
        'message', 'The online cancellation window has closed. Please contact Plusmark support for assistance.'
      );
    end if;
  end if;

  select exists (
    select 1 from public.shipments
     where order_id = o.id and status not in ('delivered', 'failed', 'returned')
  ) into v_has_shipment;

  perform public._set_order_status(
    o.id,
    'cancelled',
    case
      when v_is_post_dispatch then 'Cancelled by customer after dispatch' || coalesce(': ' || left(p_reason, 280), '')
      else 'Cancelled by customer' || coalesce(': ' || left(p_reason, 300), '')
    end,
    true
  );

  return jsonb_build_object(
    'ok', true,
    'old_status', o.status,
    'is_post_dispatch', v_is_post_dispatch,
    'has_active_shipment', v_has_shipment
  );
end $$;

grant execute on function public.cancel_own_order(uuid, text, text) to anon, authenticated;

-- Internal + Admin shipment RTO status update helper
create or replace function public._mark_shipment_rto(
  p_shipment_id uuid,
  p_status text,
  p_activity text,
  p_provider_status text default null,
  p_raw jsonb default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sh public.shipments;
  o public.orders;
  v_norm text;
  v_events jsonb;
  v_new_evt jsonb;
begin
  select * into sh from public.shipments where id = p_shipment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'shipment_not_found');
  end if;

  v_norm := case when p_status in ('returned', 'failed') then p_status else 'returned' end;
  v_new_evt := jsonb_build_object(
    'at', now(),
    'status', v_norm,
    'location', 'Return to Origin (RTO)',
    'activity', coalesce(nullif(trim(p_activity), ''), 'RTO signalled to courier')
  );
  v_events := jsonb_build_array(v_new_evt) || coalesce(sh.tracking_events, '[]'::jsonb);

  update public.shipments
     set status = v_norm,
         rto_requested_at = coalesce(rto_requested_at, now()),
         rto_reason = coalesce(nullif(trim(p_activity), ''), rto_reason),
         rto_provider_status = coalesce(nullif(trim(p_provider_status), ''), rto_provider_status),
         last_tracked_at = now(),
         tracking_events = v_events,
         provider_payload = coalesce(p_raw, provider_payload)
   where id = sh.id
   returning * into sh;

  select * into o from public.orders where id = sh.order_id for update;
  if found then
    perform public._order_event(
      o.id,
      null,
      coalesce(nullif(trim(sh.carrier_name), ''), 'Courier') || ': ' || coalesce(nullif(trim(p_activity), ''), 'RTO requested'),
      case when sh.tracking_number is not null then 'AWB ' || sh.tracking_number else null end,
      true
    );
    if o.status = 'cancelled' and not o.stock_released then
      update public.orders
         set needs_attention = 'RTO active with courier (AWB ' || coalesce(sh.tracking_number, 'Manual') || ') — restock once parcel returns'
       where id = o.id;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'shipment_id', sh.id, 'status', sh.status);
end $$;

revoke all on function public._mark_shipment_rto(uuid, text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.admin_mark_shipment_rto(
  p_shipment_id uuid,
  p_status text default 'returned',
  p_activity text default 'RTO signalled to courier',
  p_provider_status text default null,
  p_raw jsonb default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  return public._mark_shipment_rto(p_shipment_id, p_status, p_activity, p_provider_status, p_raw);
end $$;

revoke execute on function public.admin_mark_shipment_rto(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.admin_mark_shipment_rto(uuid, text, text, text, jsonb) to authenticated, service_role;

-- Admin clicks when physical RTO parcel reaches warehouse to restock inventory
create or replace function public.admin_confirm_rto_restock(
  p_order_id uuid,
  p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_pending_refund numeric := 0;
begin
  perform public.require_admin();
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;

  perform public._order_release_stock(o.id, 'return_restock');

  update public.shipments
     set status = 'returned',
         rto_provider_status = coalesce(rto_provider_status, 'rto_delivered_warehouse')
   where order_id = o.id
     and status not in ('delivered', 'failed', 'returned');

  select coalesce(sum(amount_inr), 0) into v_pending_refund
    from public.refunds
   where order_id = o.id and status in ('pending', 'failed');

  update public.orders
     set needs_attention = case
       when v_pending_refund > 0 then 'Refund of Rs ' || trim(to_char(v_pending_refund, 'FM999999990.00')) || ' pending'
       else null
     end
   where id = o.id;

  perform public._order_event(
    o.id,
    null,
    'RTO parcel received & inventory restocked',
    nullif(trim(p_note), ''),
    false
  );

  return jsonb_build_object('ok', true, 'stock_released', true);
end $$;

revoke execute on function public.admin_confirm_rto_restock(uuid, text) from public, anon;
grant execute on function public.admin_confirm_rto_restock(uuid, text) to authenticated, service_role;
