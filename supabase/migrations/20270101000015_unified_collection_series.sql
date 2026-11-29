-- =====================================================================
-- Part 15: Unified Collections & Series (single simple model)
-- =====================================================================
-- A product belongs to a Category (category_id) and optionally a
-- Collection/Series (series_id). Every row in public.series represents a
-- Collection or Series — identical in structure, differentiated only by
-- its selectable display label (`kind`: 'collection' | 'series').

alter table public.series
  add column if not exists kind text not null default 'series',
  add column if not exists blurb text,
  add column if not exists image text,
  add column if not exists active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  alter table public.series drop constraint if exists series_kind_check;
  alter table public.series
    add constraint series_kind_check check (kind in ('collection', 'series'));
exception when duplicate_object then
  null;
end $$;

drop trigger if exists series_updated on public.series;
create trigger series_updated before update on public.series
  for each row execute function public.set_updated_at();

-- Ensure deleting a collection/series cleanly detaches products rather than failing.
do $$
declare
  fk_name text;
begin
  select c.conname into fk_name
  from pg_constraint c
  where c.conrelid = 'public.products'::regclass
    and c.confrelid = 'public.series'::regclass
    and c.contype = 'f'
  limit 1;
  if fk_name is not null then
    execute format('alter table public.products drop constraint %I', fk_name);
  end if;
  alter table public.products
    add constraint products_series_id_fkey
    foreign key (series_id) references public.series(id) on delete set null;
exception when duplicate_object then
  null;
end $$;

-- Storefront only reads active Collections/Series; admins see all.
drop policy if exists series_read on public.series;
create policy series_read on public.series
  for select using (coalesce(active, true) or public.is_admin());

-- Atomic admin helper: assign a set of products to a Collection/Series.
create or replace function public.admin_set_series_products(
  p_series_id text,
  p_product_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_admin();
  if p_series_id is null or trim(p_series_id) = '' then
    raise exception 'Collection / Series id is required';
  end if;

  update public.products
  set series_id = null
  where series_id = p_series_id
    and deleted_at is null
    and not (id = any(coalesce(p_product_ids, '{}')));

  if coalesce(array_length(p_product_ids, 1), 0) > 0 then
    update public.products
    set series_id = p_series_id
    where id = any(p_product_ids)
      and deleted_at is null;
  end if;
end $$;

revoke all on function public.admin_set_series_products(text, uuid[]) from public, anon;
grant execute on function public.admin_set_series_products(text, uuid[]) to authenticated, service_role;
