-- =====================================================================
-- Part 44: Allow public storefront read of editable `storefront_policies`
--          in site_content, and enable 7-day replacement window live.
-- =====================================================================

drop policy if exists site_content_read on public.site_content;
create policy site_content_read on public.site_content
  for select
  using (
    public.is_admin()
    or key = any (array[
      'announcement',
      'header_nav',
      'storefront_theme',
      'hero_config',
      'mid_banner_config',
      'collection_series_meta',
      'marketplace_prices',
      'compare_curation',
      'product_review_settings',
      'storefront_checkout_gst',
      'prepaid_cancellation_policy',
      'product_seo_overrides',
      'site_seo_config',
      'storefront_policies'
    ])
  );

update public.store_settings
   set return_window_days = 7,
       updated_at = now()
 where id = true;
