-- Permanently remove multi-pack (Pack of 2 / 3 / 4 ...) product variants so every product
-- sells cleanly by unit/size with quantity controlled cleanly in cart.
-- order_items.variant_id has ON DELETE SET NULL, preserving historical order line snapshots intact.

delete from public.product_variants
where coalesce(pack_qty, 1) > 1
   or title ~* '\mpack\s+of\s+[2-9][0-9]*\M';

delete from public.product_options
where lower(trim(name)) in ('pack', 'pack size', 'packs');
