-- =====================================================================
-- Part 20: Prepaid cancellation charge & free time window policy
--          + admin per-order cancellation refund adjustment RPC
-- =====================================================================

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
    when 'placed' then p_status in ('confirmed','cancelled')
    when 'payment_pending' then p_status in ('cancelled')
    when 'payment_failed' then p_status in ('cancelled')
    when 'confirmed' then p_status in ('processing','dispatched','cancelled')
    when 'processing' then p_status in ('dispatched','cancelled')
    when 'dispatched' then p_status in ('delivered')
    when 'delivered' then p_status in ('return_requested')
    when 'return_requested' then p_status in ('delivered','refund_processing')
    when 'refund_processing' then p_status in ('refunded','delivered')
    else false end;
  if not v_ok then
    raise exception 'cannot move order from % to %', o.status, p_status;
  end if;
  if p_status = 'dispatched' and not exists (select 1 from public.shipments where order_id = o.id) then
    raise exception 'add a shipment with tracking before marking the order dispatched';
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
      when 'confirmed' then 'Order confirmed' when 'processing' then 'Order is being packed'
      when 'dispatched' then 'Order dispatched' when 'delivered' then 'Order delivered'
      when 'cancelled' then 'Order cancelled' when 'return_requested' then 'Return requested'
      when 'refund_processing' then 'Refund in progress' when 'refunded' then 'Order refunded'
      else p_status end, p_note);

  if p_notify then
    if p_status = 'processing' then perform public._queue_order_email(o.id, 'order_processing');
    elsif p_status = 'delivered' then perform public._queue_order_email(o.id, 'order_delivered');
    elsif p_status = 'cancelled' then
      perform public._queue_order_email(
        o.id,
        'order_cancelled',
        jsonb_strip_nulls(jsonb_build_object(
          'note', p_note,
          'refund_amount', v_amt,
          'deduction_amount', case when v_fee > 0 then v_fee else null end,
          'charge_name', case when v_fee > 0 then v_charge_name else null end
        ))
      );
    end if;
  end if;
end $$;

create or replace function public.admin_decide_cancellation_refund(
  p_order_id uuid,
  p_deduction_inr numeric default 0,
  p_charge_name text default null,
  p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_pay public.payments;
  v_existing public.refunds;
  v_refundable numeric;
  v_fee numeric;
  v_net numeric;
  v_charge text;
  v_reason text;
  v_refund_id uuid;
begin
  perform public.require_admin();
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.status <> 'cancelled' then
    raise exception 'order must be cancelled first';
  end if;
  if o.payment_status not in ('paid', 'partially_refunded') then
    raise exception 'order has no captured payment to refund';
  end if;

  v_refundable := greatest(0, round(o.total_inr - o.refunded_inr, 2));
  if v_refundable <= 0 then
    raise exception 'no refundable balance remaining';
  end if;

  v_fee := least(v_refundable, greatest(0, round(coalesce(p_deduction_inr, 0), 2)));
  v_net := greatest(0, round(v_refundable - v_fee, 2));
  v_charge := coalesce(nullif(trim(p_charge_name), ''), 'Cancellation & Handling Charge');
  v_reason := case
    when v_fee > 0 then 'Order cancelled - ' || v_charge || ': Rs ' || trim(to_char(v_fee, 'FM999999990.00'))
    else 'Order cancelled (Full refund - no charge)'
  end;

  select * into v_existing
    from public.refunds
   where order_id = o.id and status in ('pending', 'failed')
   order by created_at desc
   limit 1;

  if v_net <= 0 then
    if v_existing.id is not null then
      delete from public.refunds where id = v_existing.id;
    end if;
    update public.orders set needs_attention = null where id = o.id;
    perform public._order_event(
      o.id,
      null,
      'Cancellation charge finalized (Rs 0 refund)',
      v_reason || coalesce(' - ' || nullif(trim(p_note), ''), ''),
      true
    );
    return jsonb_build_object('ok', true, 'refund_id', null, 'amount_inr', 0, 'deduction_inr', v_fee, 'reason', v_reason);
  end if;

  if v_existing.id is not null then
    update public.refunds
       set amount_inr = v_net,
           reason = v_reason,
           status = 'pending',
           error = null
     where id = v_existing.id
     returning id into v_refund_id;
  else
    select * into v_pay from public.payments
     where order_id = o.id and status in ('captured', 'partially_refunded')
     order by created_at limit 1;
    insert into public.refunds (order_id, payment_id, amount_inr, reason, created_by)
    values (o.id, v_pay.id, v_net, v_reason, auth.uid())
    returning id into v_refund_id;
  end if;

  update public.orders
     set needs_attention = 'Refund of Rs ' || trim(to_char(v_net, 'FM999999990.00')) || ' pending'
   where id = o.id;

  perform public._order_event(
    o.id,
    null,
    'Refund amount decided: Rs ' || trim(to_char(v_net, 'FM999999990.00')),
    v_reason || coalesce(' - ' || nullif(trim(p_note), ''), ''),
    false
  );

  return jsonb_build_object(
    'ok', true,
    'refund_id', v_refund_id,
    'amount_inr', v_net,
    'deduction_inr', v_fee,
    'reason', v_reason
  );
end $$;

revoke execute on function public.admin_decide_cancellation_refund(uuid, numeric, text, text) from public, anon;
grant execute on function public.admin_decide_cancellation_refund(uuid, numeric, text, text) to authenticated, service_role;
