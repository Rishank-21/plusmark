-- =====================================================================
-- Part 34: Logged-in user browsing history & personalized recommendations
--          Stores compact per-user product views (RLS-strict, auto-trimmed to 40)
--          and computes hybrid Amazon/YouTube-style recommendations in Postgres.
-- =====================================================================

create table if not exists public.user_product_views (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_slug text not null,
  category_id text,
  series_id text,
  view_count int not null default 1 check (view_count >= 1),
  last_viewed_at timestamptz not null default now(),
  primary key (user_id, product_slug)
);

create index if not exists user_product_views_recent_idx
  on public.user_product_views (user_id, last_viewed_at desc);

alter table public.user_product_views enable row level security;
revoke all on public.user_product_views from anon, authenticated;
grant select, insert, update, delete on public.user_product_views to authenticated;

drop policy if exists user_product_views_own on public.user_product_views;
create policy user_product_views_own on public.user_product_views
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Upsert one view for the authenticated user and keep at most the latest 40 items.
create or replace function public.record_product_view(p_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cat text;
  v_ser text;
begin
  if v_uid is null or p_slug is null or btrim(p_slug) = '' then
    return;
  end if;

  select p.category_id, p.series_id
    into v_cat, v_ser
    from public.products p
   where p.slug = btrim(p_slug)
     and p.published
     and p.deleted_at is null
   limit 1;

  if not found then
    return;
  end if;

  insert into public.user_product_views (
    user_id, product_slug, category_id, series_id, view_count, last_viewed_at
  )
  values (v_uid, btrim(p_slug), v_cat, v_ser, 1, now())
  on conflict (user_id, product_slug) do update set
    category_id = excluded.category_id,
    series_id = excluded.series_id,
    view_count = least(user_product_views.view_count + 1, 999),
    last_viewed_at = now();

  delete from public.user_product_views
   where user_id = v_uid
     and product_slug in (
       select product_slug
         from public.user_product_views
        where user_id = v_uid
        order by last_viewed_at desc
        offset 40
     );
end $$;

revoke all on function public.record_product_view(text) from public, anon;
grant execute on function public.record_product_view(text) to authenticated;

-- Allow signed-in user to clear their browsing history cleanly.
create or replace function public.clear_my_product_views()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  delete from public.user_product_views where user_id = auth.uid();
end $$;

revoke all on function public.clear_my_product_views() from public, anon;
grant execute on function public.clear_my_product_views() to authenticated;

-- Hybrid Personalized Recommendations (Recently Viewed + Graph + Co-Purchase + Category/Series Affinity).
create or replace function public.get_personalized_recommendations(p_limit int default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_lim int := least(greatest(coalesce(p_limit, 12), 1), 24);
  v_recent jsonb := '[]'::jsonb;
  v_recommended jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('recently_viewed', '[]'::jsonb, 'recommended', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(v.product_slug order by v.last_viewed_at desc), '[]'::jsonb)
    into v_recent
    from (
      select uv.product_slug, uv.last_viewed_at
        from public.user_product_views uv
        join public.products p on p.slug = uv.product_slug
       where uv.user_id = v_uid
         and p.published
         and p.deleted_at is null
       order by uv.last_viewed_at desc
       limit v_lim
    ) v;

  with
  recent_views as (
    select
      uv.product_slug,
      p.id as product_id,
      p.category_id,
      p.series_id,
      uv.view_count,
      row_number() over (order by uv.last_viewed_at desc) as rec_rank
    from public.user_product_views uv
    join public.products p on p.slug = uv.product_slug
    where uv.user_id = v_uid
      and p.published
      and p.deleted_at is null
    order by uv.last_viewed_at desc
    limit 12
  ),
  cat_affinity as (
    select category_id, least(sum(view_count) * 12, 48)::int as score
    from recent_views
    where category_id is not null
    group by category_id
  ),
  series_affinity as (
    select series_id, least(sum(view_count) * 8, 32)::int as score
    from recent_views
    where series_id is not null
    group by series_id
  ),
  relation_hits as (
    select
      pr.related_product_id as candidate_id,
      sum(
        case pr.kind
          when 'bought_together' then 55
          when 'also_bought' then 48
          else 36
        end + greatest(0, 12 - rv.rec_rank * 2)
      )::int as score
    from recent_views rv
    join public.product_relations pr on pr.product_id = rv.product_id
    where rv.rec_rank <= 6
    group by pr.related_product_id
  ),
  copurchase_hits as (
    select
      oi2.product_id as candidate_id,
      least(count(distinct oi2.order_id) * 20, 60)::int as score
    from recent_views rv
    join public.order_items oi1 on oi1.product_id = rv.product_id
    join public.order_items oi2 on oi2.order_id = oi1.order_id and oi2.product_id <> oi1.product_id
    join public.orders o on o.id = oi1.order_id
      and o.status not in ('cancelled', 'payment_pending', 'payment_failed', 'placed')
    where rv.rec_rank <= 6
    group by oi2.product_id
  ),
  already_ordered as (
    select distinct oi.product_id
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    where o.user_id = v_uid
      and o.status not in ('cancelled', 'payment_failed')
  ),
  scored as (
    select
      p.slug,
      p.featured,
      p.sort_order,
      (
        coalesce(rh.score, 0) +
        coalesce(ch.score, 0) +
        coalesce(ca.score, 0) +
        coalesce(sa.score, 0) +
        case when p.featured then 10 else 0 end
      ) as total_score
    from public.products p
    left join relation_hits rh on rh.candidate_id = p.id
    left join copurchase_hits ch on ch.candidate_id = p.id
    left join cat_affinity ca on ca.category_id = p.category_id
    left join series_affinity sa on sa.series_id = p.series_id
    where p.published
      and p.deleted_at is null
      and p.id not in (select product_id from already_ordered where product_id is not null)
      and not exists (select 1 from recent_views rv where rv.product_id = p.id and rv.rec_rank <= 3)
  )
  select coalesce(jsonb_agg(s.slug), '[]'::jsonb)
    into v_recommended
    from (
      select slug
        from scored
       where total_score > 0
       order by total_score desc, featured desc, sort_order asc
       limit v_lim
    ) s;

  return jsonb_build_object(
    'recently_viewed', coalesce(v_recent, '[]'::jsonb),
    'recommended', coalesce(v_recommended, '[]'::jsonb)
  );
end $$;

revoke all on function public.get_personalized_recommendations(int) from public, anon;
grant execute on function public.get_personalized_recommendations(int) to authenticated;
