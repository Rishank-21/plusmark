-- =====================================================================
-- Part 25: Dynamic Custom Courier / 3PL Providers Support
--          Allows Admin to add unlimited courier providers with custom
--          API endpoints, tokens, webhook secrets & tracking templates.
-- =====================================================================

-- 1. Replace rigid 4-provider ID check with flexible slug check + adapter_type
do $$
declare
  v_cname text;
begin
  select c.conname into v_cname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'logistics_providers'
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%amazon_shipping%'
   limit 1;

  if v_cname is not null then
    execute format('alter table public.logistics_providers drop constraint %I', v_cname);
  end if;
end $$;

alter table public.logistics_providers
  drop constraint if exists logistics_providers_id_check,
  add constraint logistics_providers_id_check check (id ~ '^[a-z0-9][a-z0-9_-]{1,40}$'),
  add column if not exists adapter_type text not null default 'custom'
    check (adapter_type in ('shiprocket', 'delhivery', 'amazon_shipping', 'custom')),
  add column if not exists tagline text;

update public.logistics_providers
   set adapter_type = case
     when id in ('shiprocket', 'delhivery', 'amazon_shipping', 'custom') then id
     else coalesce(adapter_type, 'custom')
   end
 where id in ('shiprocket', 'delhivery', 'amazon_shipping', 'custom');
