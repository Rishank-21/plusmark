-- =====================================================================
-- Part 18: Admin team role & block RPC (allows verified aal2 admins to
-- promote/revoke/block accounts without needing SUPABASE_SECRET_KEY)
-- =====================================================================

create or replace function public.admin_set_profile_role(
  p_user_id uuid,
  p_role text default null,
  p_blocked boolean default null,
  p_full_name text default null,
  p_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.profiles;
  v_next_role text;
  v_next_blocked boolean;
  v_active_admins int;
begin
  perform public.require_admin();

  select * into v_row from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile not found for user %', p_user_id;
  end if;

  v_next_role := coalesce(nullif(trim(p_role), ''), v_row.role);
  if v_next_role not in ('customer', 'admin') then
    raise exception 'invalid role %', v_next_role;
  end if;
  v_next_blocked := coalesce(p_blocked, v_row.blocked);

  if v_row.role = 'admin' and not v_row.blocked and (v_next_role <> 'admin' or v_next_blocked) then
    if p_user_id = auth.uid() then
      raise exception 'cannot revoke or block your own active administrator account';
    end if;
    select count(*) into v_active_admins
      from public.profiles
      where role = 'admin' and not blocked and id <> p_user_id;
    if v_active_admins < 1 then
      raise exception 'at least one active administrator must remain';
    end if;
  end if;

  update public.profiles
  set
    role = v_next_role,
    blocked = v_next_blocked,
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = coalesce(nullif(trim(p_phone), ''), phone)
  where id = p_user_id
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'email', v_row.email,
    'role', v_row.role,
    'blocked', v_row.blocked
  );
end $$;

grant execute on function public.admin_set_profile_role(uuid, text, boolean, text, text) to authenticated;
