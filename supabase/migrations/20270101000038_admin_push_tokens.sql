-- Firebase Cloud Messaging (FCM) device token storage for Plusmark Admin Android app
-- Firebase project: ecomm-9935d (Android package: com.plusmark.admin)

create table if not exists public.admin_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null unique,
  device_label text,
  platform text not null default 'android' check (platform in ('android', 'ios', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_push_tokens_user_idx
  on public.admin_push_tokens (user_id, updated_at desc);

alter table public.admin_push_tokens enable row level security;
revoke all on public.admin_push_tokens from anon, authenticated;
grant select, insert, update, delete on public.admin_push_tokens to authenticated;

drop policy if exists admin_push_tokens_admin on public.admin_push_tokens;
create policy admin_push_tokens_admin on public.admin_push_tokens
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.admin_register_push_token(
  p_token text,
  p_device_label text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text := btrim(coalesce(p_token, ''));
begin
  perform public.require_admin();
  if length(v_token) < 20 then
    raise exception 'invalid_fcm_token';
  end if;

  insert into public.admin_push_tokens (user_id, fcm_token, device_label, platform, updated_at)
  values (auth.uid(), v_token, nullif(left(btrim(coalesce(p_device_label, '')), 100), ''), 'android', now())
  on conflict (fcm_token) do update
    set user_id = auth.uid(),
        device_label = coalesce(excluded.device_label, public.admin_push_tokens.device_label),
        updated_at = now();

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.admin_register_push_token(text, text) from public, anon;
grant execute on function public.admin_register_push_token(text, text) to authenticated;

create or replace function public.admin_unregister_push_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_admin();
  delete from public.admin_push_tokens
   where fcm_token = btrim(coalesce(p_token, ''))
     and (user_id = auth.uid() or public.is_admin());
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.admin_unregister_push_token(text) from public, anon;
grant execute on function public.admin_unregister_push_token(text) to authenticated;
