-- =====================================================================
-- Part 28: Default Fulfilment Mode -> Manual Shipping
--          Admin processes orders manually with India Post fallback
--          until own Live 3PL courier keys are activated.
-- =====================================================================

update public.site_content
   set value = jsonb_set(coalesce(value, '{}'::jsonb), '{defaultFulfilmentMode}', '"manual"'::jsonb, true),
       updated_at = now()
 where key = 'logistics_settings';
