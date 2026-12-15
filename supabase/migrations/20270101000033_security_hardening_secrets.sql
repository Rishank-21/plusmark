-- =====================================================================
-- Part 33: Security Hardening — Restrict site_content Secrets/Internal
--          Keys to Verified Admins Only + Lock Down Internal RPCs
-- =====================================================================

-- 1. Restrict public.site_content SELECT policy (`site_content_read`):
--    Previously `using (true)` exposed internal keys such as `logistics_settings`
--    (warehouse personal phone/email/address/GSTIN), `shiprocket_order_sync:*`,
--    and `admin_product_presets` to anyone with the public anon key.
--    Now verified admins (`public.is_admin()`) see all keys, while anonymous and
--    non-admin callers can only read explicitly public storefront configuration keys.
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
      'site_seo_config'
    ])
  );

-- 2. Defense-in-depth table privilege sweep on sensitive admin/system tables:
revoke all on
  public.logistics_providers,
  public.shipment_webhook_events,
  public.admin_ai_settings,
  public.admin_ai_audit_logs,
  public.admin_notifications,
  public.variant_costs,
  public.app_config,
  public.email_outbox,
  public.payment_events
from anon;

-- 3. Explicit execute lockdown on ALL admin/report RPCs and internal service_role
--    functions so newly replaced or overloaded functions never retain PUBLIC execute.
do $$
declare
  f record;
begin
  -- Admin & reporting RPCs (authenticated callers still verified via require_admin())
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prorettype <> 'trigger'::regtype
      and (
        p.proname like 'admin\_%' escape '\'
        or p.proname like 'report\_%' escape '\'
        or p.proname = 'require_admin'
      )
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;

  -- Internal money-moving, stock, rate-limit, webhook, email, and auto-dispatch helpers:
  -- service_role ONLY (called by Edge Functions or invoked inside SECURITY DEFINER RPCs)
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prorettype <> 'trigger'::regtype
      and p.proname = any (array[
        '_place_order',
        'compute_cart',
        'confirm_payment',
        'record_payment_failure',
        'register_payment_attempt',
        'complete_refund',
        'expire_unpaid_orders',
        'claim_emails',
        'finish_email',
        'kick_email_worker',
        'process_logistics_webhook_update',
        'claim_due_auto_dispatch_orders',
        'complete_auto_dispatch_order',
        'kick_auto_dispatch',
        '_mark_shipment_rto',
        '_set_order_status',
        '_order_release_stock',
        '_order_reserve_stock',
        '_order_event',
        '_apply_shipment_tracking_update',
        '_order_email_payload',
        '_email_subject',
        '_queue_order_email',
        '_queue_admin_email',
        '_compute_order_fulfilment_plan',
        '_upsert_address_from_json',
        '_claim_guest_history_for_user',
        '_gst_split',
        '_validate_address',
        '_rate_ok'
      ])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
