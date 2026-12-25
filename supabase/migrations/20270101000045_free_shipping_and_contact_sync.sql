-- =====================================================================
-- Part 45: Align live checkout shipping to ₹0 (Free Delivery across India)
--          and sync official contact email/phone across store_settings
--          to eliminate Google Merchant Center Misrepresentation risk.
-- =====================================================================

update public.store_settings
   set shipping_flat_inr = 0,
       free_shipping_over_inr = 0,
       seller_email = 'plusmarkretail@gmail.com',
       seller_phone = '+91 99139 67888',
       updated_at = now()
 where id = true;
