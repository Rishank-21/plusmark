-- =====================================================================
-- Part 37: Simplified Admin-Decided Cancellation Charges & Auto-Refund
--   - Removes time-window fee complexity (6hr / free window).
--   - Adds simple `charges` array (multiple rules, per order stage or 'all')
--     and `autoRefundOnCancel` toggle inside site_content['prepaid_cancellation_policy'].
--   - Adds 'processing' status to public.refunds for atomic idempotency lock
--     so concurrent auto-refund / admin-refund calls can never double-refund.
-- =====================================================================

-- 1. Allow 'processing' lock state on public.refunds
do $$
declare
  v_name text;
begin
  for v_name in
    select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
     where nsp.nspname = 'public'
       and rel.relname = 'refunds'
       and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%status%'
  loop
    execute format('alter table public.refunds drop constraint %I', v_name);
  end loop;
end $$;

alter table public.refunds
  add constraint refunds_status_check
  check (status in ('pending', 'processing', 'processed', 'failed'));

-- 2. Reset prepaid_cancellation_policy cleanly to the simplified shape
--    (preserves customerCancelEnabled & allowCancelAfterDispatch, removes time-window charges)
insert into public.site_content (key, value, updated_at)
values (
  'prepaid_cancellation_policy',
  jsonb_build_object(
    'customerCancelEnabled', true,
    'allowCancelAfterDispatch', true,
    'autoRefundOnCancel', true,
    'charges', '[]'::jsonb
  ),
  now()
)
on conflict (key) do update set
  value = jsonb_build_object(
    'customerCancelEnabled', coalesce((public.site_content.value->>'customerCancelEnabled')::boolean, true),
    'allowCancelAfterDispatch', coalesce((public.site_content.value->>'allowCancelAfterDispatch')::boolean, true),
    'autoRefundOnCancel', coalesce((public.site_content.value->>'autoRefundOnCancel')::boolean, true),
    'charges', case
      when jsonb_typeof(public.site_content.value->'charges') = 'array' then public.site_content.value->'charges'
      else '[]'::jsonb
    end
  ),
  updated_at = now();

-- 3. Simplified _set_order_status: sums enabled matching charges by order stage (no time window!)
create or replace function public._set_order_status(p_order uuid, p_status text, p_note text, p_notify boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_old_status text;
  v_stage text;
  v_ok boolean;
  v_amt numeric := 0;
  v_refundable numeric := 0;
  v_fee numeric := 0;
  v_pol jsonb;
  v_auto_refund boolean := true;
  v_charge_name text := '';
  v_rule jsonb;
  v_rule_stage text;
  v_rule_amt numeric;
  v_rule_label text;
  v_labels text[] := array[]::text[];
  v_has_active_shipment boolean := false;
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

    -- Keep warehouse stock locked when parcel is already in transit until RTO returns
    if v_old_status <> 'dispatched' then
      perform public._order_release_stock(o.id, 'sale_cancelled');
    elsif v_has_active_shipment then
      update public.shipments
         set rto_requested_at = coalesce(rto_requested_at, now()),
             rto_reason = coalesce(nullif(trim(p_note), ''), 'Cancelled in transit — RTO requested')
       where order_id = o.id
         and status not in ('delivered', 'failed', 'returned');
    end if;

    v_stage := case
      when v_old_status in ('ready_to_pack', 'packed', 'ready_to_dispatch', 'processing') then 'processing'
      when v_old_status = 'dispatched' then 'dispatched'
      when v_old_status = 'confirmed' then 'confirmed'
      else 'placed'
    end;

    select value into v_pol from public.site_content where key = 'prepaid_cancellation_policy';
    if v_pol is not null and jsonb_typeof(v_pol) = 'object' then
      v_auto_refund := coalesce((v_pol->>'autoRefundOnCancel')::boolean, true);
      if jsonb_typeof(v_pol->'charges') = 'array' then
        for v_rule in select elem from jsonb_array_elements(v_pol->'charges') elem
        loop
          if coalesce((v_rule->>'enabled')::boolean, true) is not true then
            continue;
          end if;
          v_rule_stage := lower(trim(coalesce(v_rule->>'stage', 'all')));
          v_rule_amt := greatest(0, coalesce((v_rule->>'amountInr')::numeric, 0));
          if v_rule_amt <= 0 then
            continue;
          end if;
          if v_rule_stage = 'all' or v_rule_stage = v_stage or v_rule_stage = v_old_status then
            v_fee := v_fee + v_rule_amt;
            v_rule_label := coalesce(nullif(trim(v_rule->>'label'), ''), 'Cancellation Charge');
            v_labels := array_append(v_labels, v_rule_label);
          end if;
        end loop;
      end if;
    end if;

    v_charge_name := case
      when array_length(v_labels, 1) > 0 then array_to_string(v_labels, ' + ')
      else 'Cancellation Charge'
    end;

    if o.payment_status in ('paid','partially_refunded') and o.total_inr - o.refunded_inr > 0
       and not exists (select 1 from public.refunds where order_id = o.id and status in ('pending','processing','processed')) then
      v_refundable := round(o.total_inr - o.refunded_inr, 2);
      v_fee := least(round(v_fee, 2), v_refundable);
      v_amt := greatest(0, round(v_refundable - v_fee, 2));
      v_reason := case
        when v_fee > 0 then 'Order cancelled - ' || left(v_charge_name, 180) || ': Rs ' || trim(to_char(v_fee, 'FM999999990.00'))
        else 'Order cancelled (Full refund)'
      end;

      if v_amt > 0 then
        insert into public.refunds (order_id, payment_id, amount_inr, reason, created_by)
        values (
          o.id,
          (select id from public.payments where order_id = o.id and status in ('captured','partially_refunded') order by created_at limit 1),
          v_amt,
          v_reason,
          auth.uid()
        );
        update public.orders
           set needs_attention = case
             when v_has_active_shipment and v_auto_refund then 'RTO courier cancel needed · Auto-refund Rs ' || trim(to_char(v_amt, 'FM999999990.00'))
             when v_has_active_shipment then 'RTO courier cancel needed · Refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' pending'
             when v_auto_refund then 'Auto-refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' triggered'
             else 'Refund of Rs ' || trim(to_char(v_amt, 'FM999999990.00')) || ' pending'
           end
         where id = o.id;
      else
        update public.orders
           set needs_attention = case
             when v_has_active_shipment then 'RTO courier cancel needed · ' || left(v_charge_name, 120) || ' equals paid total'
             else 'Cancelled: ' || left(v_charge_name, 120) || ' equals paid total (Rs 0 refund)'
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

  perform public._order_event(
    o.id,
    p_status,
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
      else replace(p_status, '_', ' ') end,
    p_note
  );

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
          'refund_amount', case when o.payment_status in ('paid','partially_refunded') then v_amt else null end,
          'deduction_amount', case when v_fee > 0 then v_fee else null end,
          'charge_name', case when v_fee > 0 then v_charge_name else null end,
          'rto_requested', case when v_has_active_shipment then true else null end
        ))
      );
    end if;
  end if;
end $$;

revoke all on function public._set_order_status(uuid, text, text, boolean) from public, anon, authenticated;

-- 4. Simplified cancel_own_order: removes cancelWindowMinutes time limit;
--    returns pending refund_id & auto_refund_on_cancel so client triggers auto-refund safely.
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
  v_auto_refund boolean := true;
  v_is_post_dispatch boolean := false;
  v_has_shipment boolean := false;
  v_refund public.refunds;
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
    v_auto_refund := coalesce((v_pol->>'autoRefundOnCancel')::boolean, true);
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

  select * into v_refund
    from public.refunds
   where order_id = o.id and status = 'pending'
   order by created_at desc
   limit 1;

  return jsonb_build_object(
    'ok', true,
    'old_status', o.status,
    'is_post_dispatch', v_is_post_dispatch,
    'has_active_shipment', v_has_shipment,
    'refund_id', v_refund.id,
    'refund_amount_inr', v_refund.amount_inr,
    'auto_refund_on_cancel', v_auto_refund
  );
end $$;

grant execute on function public.cancel_own_order(uuid, text, text) to anon, authenticated;
