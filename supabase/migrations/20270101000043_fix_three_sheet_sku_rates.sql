-- =====================================================================
-- Part 43: Fix 3 sheet typo SKU rates (rounded, TP + 18% GST included)
--   1. CB-1.53-P1 (Eco Premium Chalk Board, 1.5 x 3 ft):
--      rate 651 + TP 300 = 951 * 1.18 = 1122.18 -> Rs 1,122 (was Rs 768)
--   2. PM-EP-DOU-4X4FT0 (Eco Premium Double-Sided Board, 4 x 4 ft):
--      swapped rate 2050 + TP 800 = 2850 * 1.18 = 3363.00 -> Rs 3,363 (was Rs 3,869)
--   3. PM-EP-DOU-5X4FT0 (Eco Premium Double-Sided Board, 5 x 4 ft):
--      swapped rate 2479 + TP 1000 = 3479 * 1.18 = 4105.22 -> Rs 4,105 (was Rs 3,599)
-- =====================================================================

with fixes(sku, new_price_inr) as (
  values
    ('CB-1.53-P1', 1122.00::numeric(12,2)),
    ('PM-EP-DOU-4X4FT0', 3363.00::numeric(12,2)),
    ('PM-EP-DOU-5X4FT0', 4105.00::numeric(12,2))
)
update public.product_variants v
   set price_inr = f.new_price_inr,
       price_mode = 'fixed',
       compare_at_inr = null,
       updated_at = now()
  from fixes f
 where v.sku = f.sku
   and exists (
     select 1
       from public.products p
      where p.id = v.product_id
        and p.deleted_at is null
   );
