-- =====================================================================
-- Part 14: guest order + address claiming on account verification,
--          saved account cart syncing (customer_carts)
-- =====================================================================

-- 1. Server-saved cart per authenticated customer (merges guest cart on sign-up/sign-in)
create table if not exists public.customer_carts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  coupon_code text,
  shipping_method_id text,
  updated_at timestamptz not null default now()
);

drop trigger if exists customer_carts_updated on public.customer_carts;
create trigger customer_carts_updated
  before update on public.customer_carts
  for each row execute function public.set_updated_at();

alter table public.customer_carts enable row level security;
revoke all on public.customer_carts from anon, authenticated;
grant select, insert, update, delete on public.customer_carts to authenticated;

drop policy if exists customer_carts_own on public.customer_carts;
create policy customer_carts_own on public.customer_carts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Partial indexes to keep guest order/coupon linking fast
create index if not exists orders_unclaimed_email_idx
  on public.orders (lower(email))
  where user_id is null;

create index if not exists coupon_redemptions_unclaimed_email_idx
  on public.coupon_redemptions (lower(email))
  where user_id is null;

create index if not exists returns_user_idx
  on public.returns (user_id, created_at desc);

-- 3. Internal helper: save a valid order shipping/billing JSON snapshot into public.addresses
create or replace function public._upsert_address_from_json(
  p_user_id uuid,
  p_addr jsonb,
  p_fallback_name text default null,
  p_fallback_phone text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
  v_name text;
  v_phone text;
  v_line1 text;
  v_line2 text;
  v_landmark text;
  v_city text;
  v_state text;
  v_pin text;
  v_has_default boolean;
begin
  if p_user_id is null or p_addr is null or jsonb_typeof(p_addr) <> 'object' then
    return;
  end if;

  v_label := coalesce(nullif(trim(p_addr->>'label'), ''), 'Home');
  v_name := coalesce(
    nullif(trim(p_addr->>'recipientName'), ''),
    nullif(trim(p_addr->>'recipient_name'), ''),
    nullif(trim(p_addr->>'fullName'), ''),
    nullif(trim(p_addr->>'name'), ''),
    nullif(trim(p_fallback_name), '')
  );
  v_line1 := coalesce(nullif(trim(p_addr->>'line1'), ''), nullif(trim(p_addr->>'address1'), ''), nullif(trim(p_addr->>'street'), ''));
  v_line2 := nullif(trim(p_addr->>'line2'), '');
  v_landmark := nullif(trim(p_addr->>'landmark'), '');
  v_city := coalesce(nullif(trim(p_addr->>'city'), ''), nullif(trim(p_addr->>'district'), ''));
  v_state := nullif(trim(p_addr->>'state'), '');
  v_pin := regexp_replace(coalesce(nullif(trim(p_addr->>'pincode'), ''), nullif(trim(p_addr->>'postalCode'), ''), nullif(trim(p_addr->>'zip'), ''), ''), '\s', '', 'g');

  v_phone := regexp_replace(coalesce(nullif(trim(p_addr->>'phone'), ''), nullif(trim(p_addr->>'mobile'), ''), p_fallback_phone, ''), '\D', '', 'g');
  v_phone := regexp_replace(v_phone, '^91(?=[6-9][0-9]{9}$)', '');
  v_phone := regexp_replace(v_phone, '^0(?=[6-9][0-9]{9}$)', '');

  if v_name is null or v_line1 is null or v_city is null or v_state is null or v_pin is null or v_pin !~ '^[1-9][0-9]{5}$' then
    return;
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    return;
  end if;

  if exists (
    select 1 from public.addresses a
     where a.user_id = p_user_id
       and lower(trim(a.line1)) = lower(v_line1)
       and a.pincode = v_pin
       and regexp_replace(a.phone, '\D', '', 'g') = v_phone
  ) then
    return;
  end if;

  select exists (
    select 1 from public.addresses a where a.user_id = p_user_id and a.is_default_shipping
  ) into v_has_default;

  insert into public.addresses (
    user_id, label, recipient_name, phone, line1, line2, landmark, city, state, pincode,
    is_default_shipping, is_default_billing
  )
  values (
    p_user_id, v_label, v_name, v_phone, v_line1, v_line2, v_landmark, v_city, v_state, v_pin,
    not v_has_default, not v_has_default
  );
exception
  when unique_violation then
    return;
end $$;

revoke all on function public._upsert_address_from_json(uuid, jsonb, text, text) from public, anon, authenticated;

-- 4. Internal helper: claim all past guest orders & addresses matching a verified user's email
create or replace function public._claim_guest_history_for_user(p_user_id uuid, p_email text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := nullif(lower(trim(p_email)), '');
  v_confirmed timestamptz;
  v_claimed int := 0;
  v_latest record;
  v_ord record;
begin
  if p_user_id is null or v_email is null then
    return 0;
  end if;

  select email_confirmed_at into v_confirmed
    from auth.users
   where id = p_user_id and lower(email) = v_email;

  if v_confirmed is null then
    return 0;
  end if;

  update public.orders
     set user_id = p_user_id, updated_at = now()
   where user_id is null
     and lower(email) = v_email;
  get diagnostics v_claimed = row_count;

  update public.coupon_redemptions
     set user_id = p_user_id
   where user_id is null
     and lower(email) = v_email;

  update public.returns
     set user_id = p_user_id
   where user_id is null
     and order_id in (select id from public.orders where user_id = p_user_id);

  select o.customer_name, o.phone, o.shipping_address
    into v_latest
    from public.orders o
   where o.user_id = p_user_id
   order by o.placed_at desc
   limit 1;

  if found then
    begin
      update public.profiles
         set full_name = coalesce(nullif(trim(full_name), ''), nullif(trim(v_latest.customer_name), ''), nullif(trim(v_latest.shipping_address->>'recipientName'), '')),
             phone = coalesce(nullif(trim(phone), ''), nullif(trim(v_latest.phone), ''))
       where id = p_user_id;
    exception
      when unique_violation then
        update public.profiles
           set full_name = coalesce(nullif(trim(full_name), ''), nullif(trim(v_latest.customer_name), ''), nullif(trim(v_latest.shipping_address->>'recipientName'), ''))
         where id = p_user_id;
    end;
  end if;

  for v_ord in
    select o.customer_name, o.phone, o.shipping_address, o.billing_address
      from public.orders o
     where o.user_id = p_user_id
     order by o.placed_at desc
  loop
    perform public._upsert_address_from_json(p_user_id, v_ord.shipping_address, v_ord.customer_name, v_ord.phone);
    perform public._upsert_address_from_json(p_user_id, v_ord.billing_address, v_ord.customer_name, v_ord.phone);
  end loop;

  return v_claimed;
end $$;

revoke all on function public._claim_guest_history_for_user(uuid, text) from public, anon, authenticated;

-- 5. Trigger on auth.users: auto-claim whenever a user signs up confirmed or confirms email later
create or replace function public.handle_auth_user_claim_guest()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null then
    perform public._claim_guest_history_for_user(new.id, new.email);
  end if;
  return new;
end $$;

revoke all on function public.handle_auth_user_claim_guest() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_claim_guest on auth.users;
create trigger on_auth_user_created_claim_guest
  after insert on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.handle_auth_user_claim_guest();

drop trigger if exists on_auth_user_confirmed_claim_guest on auth.users;
create trigger on_auth_user_confirmed_claim_guest
  after update of email_confirmed_at, email on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.handle_auth_user_claim_guest();

-- 6. Public authenticated RPC: called on login/session load so email-matched guest orders + same-browser token-verified guest orders link immediately
create or replace function public.claim_my_guest_history(p_guest_orders jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_claimed int := 0;
  v_extra int := 0;
  v_elem jsonb;
  v_oid uuid;
  v_tok text;
  v_addr_count int := 0;
  v_ord record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'login_required');
  end if;

  select email, email_confirmed_at
    into v_email, v_confirmed
    from auth.users
   where id = v_uid;

  if v_confirmed is null then
    return jsonb_build_object('ok', false, 'error', 'email_not_confirmed');
  end if;

  v_claimed := public._claim_guest_history_for_user(v_uid, v_email);

  if p_guest_orders is not null and jsonb_typeof(p_guest_orders) = 'array' then
    for v_elem in
      select value from jsonb_array_elements(p_guest_orders) limit 25
    loop
      begin
        v_oid := nullif(trim(v_elem->>'id'), '')::uuid;
      exception
        when others then v_oid := null;
      end;
      v_tok := nullif(trim(v_elem->>'token'), '');
      if v_oid is not null and v_tok is not null then
        update public.orders
           set user_id = v_uid, updated_at = now()
         where id = v_oid
           and user_id is null
           and guest_token = v_tok;
        if found then
          v_extra := v_extra + 1;
          update public.returns
             set user_id = v_uid
           where user_id is null and order_id = v_oid;
          select o.customer_name, o.phone, o.shipping_address, o.billing_address
            into v_ord
            from public.orders o
           where o.id = v_oid;
          if found then
            perform public._upsert_address_from_json(v_uid, v_ord.shipping_address, v_ord.customer_name, v_ord.phone);
            perform public._upsert_address_from_json(v_uid, v_ord.billing_address, v_ord.customer_name, v_ord.phone);
          end if;
        end if;
      end if;
    end loop;
  end if;

  select count(*) into v_addr_count from public.addresses where user_id = v_uid;
  return jsonb_build_object('ok', true, 'orders_linked', v_claimed + v_extra, 'addresses_total', v_addr_count);
end $$;

revoke all on function public.claim_my_guest_history(jsonb) from public, anon;
grant execute on function public.claim_my_guest_history(jsonb) to authenticated;

-- 7. Idempotent backfill for existing verified accounts with historical guest orders
do $$
declare
  v_user record;
begin
  for v_user in
    select distinct u.id, u.email
      from auth.users u
      join public.orders o
        on o.user_id is null
       and lower(o.email) = lower(u.email)
     where u.email_confirmed_at is not null
  loop
    perform public._claim_guest_history_for_user(v_user.id, v_user.email);
  end loop;
end $$;
