-- =====================================================================
-- Part 21: Customer order cancellation time window enforcement
--          Admin sets customerCancelEnabled + cancelWindowMinutes
--          in site_content ('prepaid_cancellation_policy').
-- =====================================================================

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
  if o.status not in ('placed','payment_pending','payment_failed','confirmed') then
    return jsonb_build_object(
      'ok', false,
      'error', 'too_late',
      'message', 'This order can no longer be cancelled online. Please contact us.'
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

grant execute on function public.cancel_own_order(uuid, text, text) to anon, authenticated;
