-- =====================================================================
-- Part 26: Refund Rules Hardening
--  1. Restore cancellation email refund/deduction metadata dropped in 000024
--     while keeping all packing & ready_to_dispatch workflow gates intact.
--  2. Ensure coupon-discounted return refunds cap auto-computed default
--     proration cleanly to remaining refundable balance.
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
          'charge_name', case when v_fee > 0 then v_charge_name else null end
        ))
      );
    end if;
  end if;
end $$;

revoke all on function public._set_order_status(uuid, text, text, boolean) from public, anon, authenticated;

-- Cap automatic prorated return refund to remaining order balance on coupon-discounted orders when no explicit amount is supplied
create or replace function public.admin_decide_return(
  p_return_id uuid, p_action text, p_note text default null, p_refund_inr numeric default null,
  p_tracking_number text default null, p_tracking_url text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rt public.returns; o public.orders; r record; v_amt numeric; v_cap numeric; v_after int; v_refund uuid; v_open int;
begin
  perform public.require_admin();
  select * into rt from public.returns where id = p_return_id for update;
  if not found then raise exception 'return not found'; end if;
  select * into o from public.orders where id = rt.order_id for update;

  if p_action = 'approve' then
    if rt.status <> 'requested' then raise exception 'return is %', rt.status; end if;
    update public.returns set status = 'approved', admin_note = coalesce(p_note, admin_note) where id = rt.id;
    perform public._queue_order_email(o.id, 'return_approved', jsonb_build_object('return_number', rt.return_number, 'note', p_note), o.id || ':ra:' || rt.id);
  elsif p_action = 'reject' then
    if rt.status not in ('requested','approved') then raise exception 'return is %', rt.status; end if;
    update public.returns set status = 'rejected', admin_note = coalesce(p_note, admin_note) where id = rt.id;
    select count(*) into v_open from public.returns where order_id = o.id and id <> rt.id
       and status in ('requested','approved','pickup_scheduled','received');
    if v_open = 0 and o.status = 'return_requested' then
      perform public._set_order_status(o.id, 'delivered', 'Return rejected', false);
    end if;
    perform public._queue_order_email(o.id, 'return_rejected', jsonb_build_object('return_number', rt.return_number, 'note', p_note), o.id || ':rj:' || rt.id);
  elsif p_action = 'schedule_pickup' then
    if rt.status not in ('approved','pickup_scheduled') then raise exception 'approve the return first'; end if;
    update public.returns set status = 'pickup_scheduled', return_tracking_number = p_tracking_number,
           return_tracking_url = p_tracking_url, admin_note = coalesce(p_note, admin_note) where id = rt.id;
  elsif p_action = 'receive' then
    if rt.status not in ('approved','pickup_scheduled') then raise exception 'return must be approved first'; end if;
    for r in select ri.id, ri.quantity, ri.restock, oi.variant_id, oi.id as item_id
               from public.return_items ri join public.order_items oi on oi.id = ri.order_item_id
              where ri.return_id = rt.id loop
      update public.order_items set returned_qty = returned_qty + r.quantity where id = r.item_id;
      if r.restock and r.variant_id is not null then
        update public.product_variants set stock = stock + r.quantity
         where id = r.variant_id and track_inventory returning stock into v_after;
        if found then
          insert into public.inventory_movements (variant_id, delta, stock_after, reason, order_id, note, created_by)
          values (r.variant_id, r.quantity, v_after, 'return_restock', o.id, 'Return ' || rt.return_number, auth.uid());
        end if;
        update public.return_items set restocked = true where id = r.id;
      end if;
    end loop;
    update public.returns set status = 'received', admin_note = coalesce(p_note, admin_note) where id = rt.id;
    perform public._queue_order_email(o.id, 'return_received', jsonb_build_object('return_number', rt.return_number), o.id || ':rc:' || rt.id);
  elsif p_action = 'refund' then
    if rt.status <> 'received' then raise exception 'mark the return received before refunding'; end if;
    if rt.resolution <> 'refund' then raise exception 'this return is for %, not a refund', rt.resolution; end if;
    select coalesce(sum(round(oi.line_total_inr * ri.quantity / oi.quantity, 2)), 0) into v_amt
      from public.return_items ri join public.order_items oi on oi.id = ri.order_item_id where ri.return_id = rt.id;
    if p_refund_inr is null then
      select greatest(0, round(o.total_inr - o.refunded_inr - coalesce(sum(amount_inr), 0), 2)) into v_cap
        from public.refunds where order_id = o.id and status = 'pending';
      v_amt := least(v_amt, v_cap);
    else
      v_amt := p_refund_inr;
    end if;
    v_refund := public.admin_create_refund(o.id, v_amt, 'Return ' || rt.return_number, rt.id);
    update public.returns set refund_inr = v_amt, admin_note = coalesce(p_note, admin_note) where id = rt.id;
    if o.status in ('return_requested','delivered') then
      if o.status = 'delivered' then perform public._set_order_status(o.id, 'return_requested', null, false); end if;
      perform public._set_order_status(o.id, 'refund_processing', 'Refund for return ' || rt.return_number, false);
    end if;
    return jsonb_build_object('ok', true, 'refund_id', v_refund, 'amount_inr', v_amt);
  elsif p_action = 'close' then
    update public.returns set status = 'closed', admin_note = coalesce(p_note, admin_note) where id = rt.id;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public._order_event(o.id, null, 'Return ' || rt.return_number || ': ' || p_action, p_note, false);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.admin_decide_return(uuid, text, text, numeric, text, text) from public, anon;
grant execute on function public.admin_decide_return(uuid, text, text, numeric, text, text) to authenticated, service_role;

-- Allow Admin to safely adjust amount/reason on any pending or failed refund before manual or gateway payout
create or replace function public.admin_adjust_pending_refund(
  p_refund_id uuid,
  p_amount_inr numeric,
  p_reason text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  rf public.refunds;
  o public.orders;
  v_other_pending numeric;
  v_max numeric;
  v_amt numeric;
begin
  perform public.require_admin();
  select * into rf from public.refunds where id = p_refund_id for update;
  if not found then raise exception 'refund not found'; end if;
  if rf.status not in ('pending', 'failed') then
    raise exception 'only pending or failed refunds can be adjusted';
  end if;
  select * into o from public.orders where id = rf.order_id for update;
  select coalesce(sum(amount_inr), 0) into v_other_pending
    from public.refunds
   where order_id = o.id and status = 'pending' and id <> rf.id;
  v_max := greatest(0, round(o.total_inr - o.refunded_inr - v_other_pending, 2));
  v_amt := round(coalesce(p_amount_inr, 0), 2);
  if v_amt <= 0 or v_amt > v_max then
    raise exception 'refund amount must be between Rs 0.01 and Rs %', v_max;
  end if;
  update public.refunds
     set amount_inr = v_amt,
         reason = coalesce(nullif(trim(p_reason), ''), reason),
         status = 'pending',
         error = null
   where id = rf.id;
end $$;

revoke execute on function public.admin_adjust_pending_refund(uuid, numeric, text) from public, anon;
grant execute on function public.admin_adjust_pending_refund(uuid, numeric, text) to authenticated, service_role;
