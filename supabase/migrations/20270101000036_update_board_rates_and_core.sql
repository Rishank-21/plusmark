-- =====================================================================
-- Part 36: Update Plusmark board rates (GST-inclusive 18%, rounded INR),
--          clear stale compare_at_inr MRPs, set gst_rate = 18, and
--          record Particle Board / Softboard inside material specs.
--          Also ensures deluxe-standard-ceramic-chalk-board exists & is published.
-- =====================================================================

-- 1. Ensure deluxe-standard-ceramic-chalk-board product + variants exist
insert into public.products (
  slug, name, brand, category_id, series_id, subcategory_ids,
  surface, frame, corners, magnetic, double_sided, board_type, surface_kind,
  blurb, description, specs, tags, price_mode, gst_rate, hsn_code,
  minimum_order_quantity, bulk_suggestion_quantity, enquiry_only, needs_data, published, featured
)
values (
  'deluxe-standard-ceramic-chalk-board',
  'Deluxe Standard Ceramic Chalk Board',
  'Plusmark',
  'chalk-boards',
  'deluxe-standard',
  array['chalk-boards-ceramic']::text[],
  'P3 Vitreous Enamel Green Ceramic Steel',
  'Aluminium frame',
  'Electroplated Chrome Corners',
  true, false, 'ceramic', 'chalk',
  'Deluxe Standard Ceramic Chalk Board: P3 Vitreous Enamel Green Ceramic Steel · Aluminium frame. Made to order in the sizes listed here.',
  'The Deluxe Standard Ceramic Chalk Board combines a porcelain enamel / ceramic steel green chalk surface that accepts magnets with an aluminium frame and Electroplated Chrome Corners. Ideal for colleges and institutions requiring long surface life with standard framing.',
  '[{"label":"Type","value":"Ceramic Steel Magnetic Chalk Board"},{"label":"Surface","value":"Ceramic steel green chalk surface; accepts magnets"},{"label":"Product Life","value":"Designed for very long product life under regular institutional use"},{"label":"Design","value":"Aluminium frame with Electroplated Chrome Corners"},{"label":"Inside material","value":"Particle Board"}]'::jsonb,
  array['deluxe standard', 'chalkboard', 'green board', 'blackboard', 'chalk writing board', 'magnetic', 'magnetic board', 'accepts magnets', 'ceramic steel', 'e3 ceramic', 'porcelain enamel', '3x4', '4x4', '5x4', '6x4', '8x4']::text[],
  'fixed', 18, '96100000', 1, 10, false, false, true, false
)
on conflict (slug) do update set
  gst_rate = 18,
  price_mode = 'fixed',
  needs_data = false,
  published = true,
  specs = excluded.specs;

insert into public.product_media (product_id, public_id, alt, width, height, source, sort_order)
select p.id, '/images/plusmark/media/cloud/products/deluxe-standard-chalk-board.webp',
       'Deluxe Standard Ceramic Chalk Board - Deluxe Standard chalk board by Plusmark', 1400, 1400, 'product', 0
from public.products p
where p.slug = 'deluxe-standard-ceramic-chalk-board'
  and not exists (select 1 from public.product_media m where m.product_id = p.id);

insert into public.product_options (product_id, name, kind, sort_order)
select p.id, 'Size', 'size', 0 from public.products p where p.slug = 'deluxe-standard-ceramic-chalk-board'
on conflict (product_id, name) do nothing;

insert into public.product_option_values (option_id, value, width_cm, height_cm, sort_order)
select o.id, v.val, v.w, v.h, v.ord
from public.product_options o
join public.products p on p.id = o.product_id
cross join (values
  ('3 x 4 ft', 122, 91, 0),
  ('4 x 4 ft', 122, 122, 1),
  ('5 x 4 ft', 152, 122, 2),
  ('6 x 4 ft', 183, 122, 3),
  ('8 x 4 ft', 244, 122, 4)
) as v(val, w, h, ord)
where p.slug = 'deluxe-standard-ceramic-chalk-board' and o.name = 'Size'
on conflict (option_id, value) do nothing;

insert into public.product_variants (
  product_id, sku, external_ref, title, options, price_mode, price_inr, compare_at_inr,
  stock, track_inventory, allow_backorder, available, lead_time_days, pack_qty, sort_order
)
select
  p.id, v.sku, v.ext_ref, v.sz, jsonb_build_object('Size', v.sz),
  'fixed', v.price, null, 0, false, true, true, 3, 1, v.ord
from public.products p
cross join (values
  ('PM-DSCCB-34', 'deluxe-standard-ceramic-chalk-board--3-x-4-ft', '3 x 4 ft', 4967::numeric(12,2), 0),
  ('PM-DSCCB-44', 'deluxe-standard-ceramic-chalk-board--4-x-4-ft', '4 x 4 ft', 6584::numeric(12,2), 1),
  ('PM-DSCCB-54', 'deluxe-standard-ceramic-chalk-board--5-x-4-ft', '5 x 4 ft', 8166::numeric(12,2), 2),
  ('PM-DSCCB-64', 'deluxe-standard-ceramic-chalk-board--6-x-4-ft', '6 x 4 ft', 9762::numeric(12,2), 3),
  ('PM-DSCCB-84', 'deluxe-standard-ceramic-chalk-board--8-x-4-ft', '8 x 4 ft', 12997::numeric(12,2), 4)
) as v(sku, ext_ref, sz, price, ord)
where p.slug = 'deluxe-standard-ceramic-chalk-board'
on conflict (external_ref) do update set
  price_mode = 'fixed',
  price_inr = excluded.price_inr,
  compare_at_inr = null,
  available = true;

-- 2. Ensure store_settings marks prices GST-inclusive
update public.store_settings set price_includes_gst = true where id = true;

-- 3. Update gst_rate = 18, price_mode = 'fixed', needs_data = false, and Inside material specs for all 28 products
with spec_updates (slug, specs) as (values
  ('metallic-premium-white-board', '[{"label":"Type","value":"Non-Magnetic White Board"},{"label":"Material","value":"High-quality, durable materials with High Gloss Marker Grade HPL Sheet"},{"label":"Design","value":"Heavy-duty framing with Signature Dual-Tone Corners"},{"label":"Frame","value":"Aluminium Anodized Frame"},{"label":"Surface","value":"Ultra-smooth, high-gloss surface for effortless writing and easy erasing"},{"label":"Durability","value":"Extremely long-lasting and highly resistant to wear and tear"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('metallic-premium-magnetic-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Board"},{"label":"Surface","value":"Resin coated writing surface suitable for marker (white) and chalk (green) boards"},{"label":"Magnetic Use","value":"Compatible with magnetic accessories such as magnets, charts, and holders"},{"label":"Design","value":"Heavy-duty aluminium framing with Signature Dual-Tone Corners"},{"label":"Finish","value":"Smooth writing surface for regular writing and erasing"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('metallic-premium-ceramic-board', '[{"label":"Type","value":"Ceramic Steel Magnetic Board"},{"label":"Surface","value":"Ceramic steel / porcelain enamel steel surface, available in White Board (marker writing) and Chalk Board (chalk writing) options"},{"label":"Product Life","value":"Designed for very long product life under regular institutional use"},{"label":"Performance","value":"Hard, non-porous surface suitable for continuous writing and frequent cleaning"},{"label":"Finish","value":"Smooth writing surface with consistent performance over time"},{"label":"Maintenance","value":"Easy to clean and maintain for daily classroom use"},{"label":"Design","value":"Aluminium frame with Signature Dual-Tone Corners"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('metallic-premium-chalk-board', '[{"label":"Type","value":"Non-Magnetic Chalk Board"},{"label":"Material","value":"High-quality materials with Particle Board inside core"},{"label":"Design","value":"Heavy-duty aluminium framing with Signature Dual-Tone Corners"},{"label":"Surface","value":"Hardcore Chalk Grade HPL Sheet with enhanced scratch resistance; non-reflective, glare-free, with clear visibility from all angles"},{"label":"Durability","value":"Designed for intensive daily institutional use"},{"label":"Installation","value":"Wall-mountable, easy to install"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('metallic-premium-magnetic-chalk-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Chalk Board"},{"label":"Surface","value":"Resin coated green chalk surface; accepts magnets"},{"label":"Magnetic Use","value":"Compatible with magnetic pins, dusters, and charts"},{"label":"Design","value":"Heavy-duty aluminium framing with Signature Dual-Tone Corners"},{"label":"Finish","value":"Smooth green writing surface for regular chalk writing and erasing"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('metallic-premium-ceramic-chalk-board', '[{"label":"Type","value":"Ceramic Steel Magnetic Chalk Board"},{"label":"Surface","value":"Ceramic steel / porcelain enamel green chalk surface; accepts magnets"},{"label":"Product Life","value":"Designed for very long product life under regular institutional use"},{"label":"Design","value":"Aluminium frame with Signature Dual-Tone Corners"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('metallic-premium-notice-board', '[{"label":"Material","value":"Premium aluminium construction with Signature Dual-Tone Corners"},{"label":"Surface","value":"2 mm Blazer Cloth with long-lasting colour retention"},{"label":"Durability","value":"Highest grade, designed for long-term institutional use"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('eco-premium-white-board', '[{"label":"Type","value":"Non-Magnetic White Board"},{"label":"Material","value":"Premium-grade materials with High Gloss Marker Grade HPL Sheet for enhanced durability"},{"label":"Design","value":"ABS Dual-Tone Corner Design for added strength and refined appearance"},{"label":"Frame","value":"Aluminium Anodized Frame"},{"label":"Surface","value":"Smooth, high-gloss surface ensuring seamless writing experience"},{"label":"Durability","value":"Reliable and long-lasting for daily institutional use"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-premium-magnetic-board', '[{"label":"Backing","value":"Protective rear sheet with rust-resistant finish"},{"label":"Mounting","value":"Horizontal & vertical wall mount"},{"label":"Warranty","value":"1-year manufacturer warranty against manufacturing defects"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('eco-premium-chalk-board', '[{"label":"Type","value":"Non-Magnetic Chalk Board"},{"label":"Material","value":"Premium-grade strong materials"},{"label":"Design","value":"ABS Dual-Tone Corner Design for added strength"},{"label":"Surface","value":"Hardcore Chalk Grade HPL Sheet with enhanced scratch resistance; non-reflective and glare-free with clear visibility from all angles"},{"label":"Durability","value":"Reliable and long-lasting for regular institutional use"},{"label":"Warranty","value":"1-year manufacturer warranty against manufacturing defects."},{"label":"Ideal for","value":"Home, Office, Play School, Tuition, Kids Learning"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-premium-magnetic-chalk-board', '[{"label":"Visibility","value":"Low-glare matte surface clear from all classroom angles"},{"label":"Mounting","value":"Horizontal & vertical wall mount"},{"label":"Warranty","value":"1-year manufacturer warranty against manufacturing defects"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('eco-premium-both-side-board', '[{"label":"Type","value":"Non-Magnetic Both Side Board"},{"label":"Surfaces","value":"Front: White Board (marker writing) · Back: Chalk Board (chalk writing)"},{"label":"Frame","value":"Premium Aluminium Anodised Frame"},{"label":"Design","value":"ABS Dual-Tone Edge"},{"label":"Installation","value":"Quick wall-mount installation, horizontal or vertical"},{"label":"Warranty","value":"1-year manufacturer warranty against manufacturing defects."},{"label":"Ideal for","value":"Home, Office, School, industrial use, Restaurants & Cafés"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-premium-notice-board', '[{"label":"Material","value":"Premium-grade construction for reliable performance"},{"label":"Surface","value":"2 mm Blazer Cloth suitable for regular institutional use"},{"label":"Durability","value":"Long-lasting with consistent performance"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('deluxe-standard-white-board', '[{"label":"Type","value":"Non-Magnetic White Board"},{"label":"Material","value":"Regular quality materials"},{"label":"Design","value":"Electroplated Chrome Corners for a clean and professional look"},{"label":"Surface","value":"High Gloss Melamine Writing Surface, smooth and easy to clean"},{"label":"Durability","value":"Dependable for regular use"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-magnetic-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Board"},{"label":"Surface","value":"Resin coated writing surface available in white and green options"},{"label":"Magnetic Use","value":"Suitable for standard magnetic accessories"},{"label":"Design","value":"Aluminium frame with Electroplated Chrome Corners"},{"label":"Finish","value":"Smooth surface suitable for daily classroom or office writing"},{"label":"Build","value":"Balanced construction for regular use"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-ceramic-board', '[{"label":"Type","value":"Ceramic Steel Magnetic Board"},{"label":"Surface","value":"Ceramic steel / porcelain enamel steel surface, available in White Board (marker writing) and Chalk Board (chalk writing) options"},{"label":"Product Life","value":"Designed for very long product life under regular institutional use"},{"label":"Performance","value":"Hard, non-porous surface suitable for continuous writing and frequent cleaning"},{"label":"Finish","value":"Smooth writing surface with consistent performance over time"},{"label":"Maintenance","value":"Easy to clean and maintain for daily classroom use"},{"label":"Design","value":"Aluminium frame with Electroplated Chrome Corners"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-chalk-board', '[{"label":"Type","value":"Non-Magnetic Chalk Board"},{"label":"Material","value":"Regular quality materials with balanced performance"},{"label":"Design","value":"Electroplated Chrome Corners for a clean finish"},{"label":"Surface","value":"Chalk Grade HPL Sheet; non-reflective, glare-free, with clear visibility from all angles"},{"label":"Durability","value":"Durable and dependable for everyday use"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-magnetic-chalk-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Chalk Board"},{"label":"Surface","value":"Resin coated green chalk writing surface; accepts magnets"},{"label":"Magnetic Use","value":"Suitable for standard magnetic accessories"},{"label":"Design","value":"Aluminium frame with Electroplated Chrome Corners"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-ceramic-chalk-board', '[{"label":"Type","value":"Ceramic Steel Magnetic Chalk Board"},{"label":"Surface","value":"Ceramic steel green chalk surface; accepts magnets"},{"label":"Product Life","value":"Designed for very long product life under regular institutional use"},{"label":"Design","value":"Aluminium frame with Electroplated Chrome Corners"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('deluxe-standard-notice-board', '[{"label":"Material","value":"Standard quality materials with Electroplated Chrome Corners"},{"label":"Surface","value":"Super Fine Velvet Cloth for everyday pin usage"},{"label":"Durability","value":"Reliable for daily use"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('deluxe-45mm-adc-notice-board-double-door', '[{"label":"Type","value":"Acrylic Door Covered Notice Board (Double Door Design)"},{"label":"Framing","value":"Deluxe 45 mm Triple Aluminium Framing for added strength and premium appearance"},{"label":"Cover","value":"Transparent acrylic door cover to protect notices from dust and handling"},{"label":"Locking","value":"Secure double-door system suitable for controlled notice display"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('deluxe-45mm-adc-notice-board-single-door', '[{"label":"Type","value":"Acrylic door covered notice board with single door design"},{"label":"Framing","value":"Deluxe 45 mm triple aluminium framing for strength, stability, and long-term durability"},{"label":"Cover","value":"Transparent acrylic door cover to protect displayed notices from dust, moisture, and handling"},{"label":"Locking","value":"Secure single-door locking system for controlled and safe notice display"},{"label":"Performance","value":"Smooth door operation with clear visibility of notices"},{"label":"Finish","value":"Neat and professional finish suitable for regular indoor use"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('eco-regular-white-board', '[{"label":"Type","value":"Non-Magnetic White Board"},{"label":"Material","value":"Cost-effective, regular materials"},{"label":"Design","value":"Lightweight frame with standard plastic corners, easy to handle and install"},{"label":"Surface","value":"High Gloss Melamine Writing Surface suitable for basic writing needs"},{"label":"Durability","value":"Good for light use and budget-friendly applications"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-regular-magnetic-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Board"},{"label":"Surface","value":"Resin coated writing surface in white and green variants"},{"label":"Magnetic Use","value":"Supports basic magnetic accessories"},{"label":"Design","value":"Lightweight aluminium frame with standard plastic corners"},{"label":"Finish","value":"Functional writing surface for basic requirements"},{"label":"Build","value":"Economical option designed for light usage"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-regular-chalk-board', '[{"label":"Type","value":"Non-Magnetic Chalk Board"},{"label":"Material","value":"Cost-effective, regular materials"},{"label":"Design","value":"Lightweight frame with standard plastic corners"},{"label":"Surface","value":"Chalk Grade HPL Sheet; non-reflective, glare-free, with clear visibility from all angles"},{"label":"Durability","value":"Suitable for light and economical use"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-regular-magnetic-chalk-board', '[{"label":"Type","value":"Resin Coated Steel Magnetic Chalk Board"},{"label":"Surface","value":"Resin coated green chalk writing surface; accepts magnets"},{"label":"Magnetic Use","value":"Supports basic magnetic accessories"},{"label":"Design","value":"Lightweight aluminium frame with standard plastic corners"},{"label":"Inside material","value":"Particle Board"}]'::jsonb),
  ('eco-regular-notice-board', '[{"label":"Material","value":"Economical materials with standard plastic corners"},{"label":"Surface","value":"Super Fine Velvet Cloth for basic pin-up needs"},{"label":"Durability","value":"Suitable for light and occasional use"},{"label":"Inside material","value":"Softboard"}]'::jsonb),
  ('eco-adc-notice-board-single-door', '[{"label":"Type","value":"Acrylic door covered notice board with single door design"},{"label":"Framing","value":"Lightweight aluminium framing for economical and practical use"},{"label":"Cover","value":"Transparent acrylic door cover to protect notices from dust and handling"},{"label":"Locking","value":"Single-door locking system for safe and controlled notice display"},{"label":"Performance","value":"Smooth door operation with clear visibility of displayed notices"},{"label":"Finish","value":"Clean and simple finish suitable for regular indoor applications"},{"label":"Inside material","value":"Softboard"}]'::jsonb)
)
update public.products p
set
  gst_rate = 18,
  price_mode = 'fixed',
  needs_data = false,
  specs = su.specs
from spec_updates su
where p.slug = su.slug;

-- 4. Update all single-board variant prices to rounded GST-inclusive (18%) Sheet1 rates & clear compare_at_inr
with price_updates (external_ref, price_inr) as (values
  ('metallic-premium-white-board--2-x-3-ft', 1458::numeric(12,2)),
  ('metallic-premium-white-board--2-x-4-ft', 1857::numeric(12,2)),
  ('metallic-premium-white-board--3-x-4-ft', 2559::numeric(12,2)),
  ('metallic-premium-white-board--4-x-4-ft', 3646::numeric(12,2)),
  ('metallic-premium-white-board--5-x-4-ft', 4083::numeric(12,2)),
  ('metallic-premium-white-board--6-x-4-ft', 4846::numeric(12,2)),
  ('metallic-premium-white-board--8-x-4-ft', 6407::numeric(12,2)),
  ('metallic-premium-magnetic-board--2-x-3-ft', 1856::numeric(12,2)),
  ('metallic-premium-magnetic-board--2-x-4-ft', 2387::numeric(12,2)),
  ('metallic-premium-magnetic-board--3-x-4-ft', 3352::numeric(12,2)),
  ('metallic-premium-magnetic-board--4-x-4-ft', 4499::numeric(12,2)),
  ('metallic-premium-magnetic-board--5-x-4-ft', 5407::numeric(12,2)),
  ('metallic-premium-magnetic-board--6-x-4-ft', 6435::numeric(12,2)),
  ('metallic-premium-magnetic-board--8-x-4-ft', 8527::numeric(12,2)),
  ('metallic-premium-ceramic-board--2-x-3-ft', 2922::numeric(12,2)),
  ('metallic-premium-ceramic-board--2-x-4-ft', 3808::numeric(12,2)),
  ('metallic-premium-ceramic-board--3-x-4-ft', 5485::numeric(12,2)),
  ('metallic-premium-ceramic-board--4-x-4-ft', 7251::numeric(12,2)),
  ('metallic-premium-ceramic-board--5-x-4-ft', 8959::numeric(12,2)),
  ('metallic-premium-ceramic-board--6-x-4-ft', 10698::numeric(12,2)),
  ('metallic-premium-ceramic-board--8-x-4-ft', 14210::numeric(12,2)),
  ('metallic-premium-chalk-board--2-x-3-ft', 1560::numeric(12,2)),
  ('metallic-premium-chalk-board--2-x-4-ft', 1993::numeric(12,2)),
  ('metallic-premium-chalk-board--3-x-4-ft', 2761::numeric(12,2)),
  ('metallic-premium-chalk-board--4-x-4-ft', 3671::numeric(12,2)),
  ('metallic-premium-chalk-board--5-x-4-ft', 4421::numeric(12,2)),
  ('metallic-premium-chalk-board--6-x-4-ft', 5253::numeric(12,2)),
  ('metallic-premium-chalk-board--8-x-4-ft', 6950::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--2-x-3-ft', 1856::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--2-x-4-ft', 2387::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--3-x-4-ft', 3352::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--4-x-4-ft', 4499::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--5-x-4-ft', 5407::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--6-x-4-ft', 6435::numeric(12,2)),
  ('metallic-premium-magnetic-chalk-board--8-x-4-ft', 8527::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--2-x-3-ft', 2922::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--2-x-4-ft', 3808::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--3-x-4-ft', 5485::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--4-x-4-ft', 7251::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--5-x-4-ft', 8959::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--6-x-4-ft', 10698::numeric(12,2)),
  ('metallic-premium-ceramic-chalk-board--8-x-4-ft', 14210::numeric(12,2)),
  ('metallic-premium-notice-board--2-x-3-ft', 1520::numeric(12,2)),
  ('metallic-premium-notice-board--2-x-4-ft', 1938::numeric(12,2)),
  ('metallic-premium-notice-board--3-x-4-ft', 2680::numeric(12,2)),
  ('metallic-premium-notice-board--4-x-4-ft', 3552::numeric(12,2)),
  ('metallic-premium-notice-board--5-x-4-ft', 4286::numeric(12,2)),
  ('metallic-premium-notice-board--6-x-4-ft', 5089::numeric(12,2)),
  ('metallic-premium-notice-board--8-x-4-ft', 6732::numeric(12,2)),
  ('eco-premium-white-board--1-x-1-ft', 401::numeric(12,2)),
  ('eco-premium-white-board--1-x-1-5-ft', 479::numeric(12,2)),
  ('eco-premium-white-board--1-x-2-ft', 566::numeric(12,2)),
  ('eco-premium-white-board--1-5-x-2-ft', 735::numeric(12,2)),
  ('eco-premium-white-board--2-x-2-ft', 949::numeric(12,2)),
  ('eco-premium-white-board--1-5-x-3-ft', 1050::numeric(12,2)),
  ('eco-premium-white-board--2-x-3-ft', 1317::numeric(12,2)),
  ('eco-premium-white-board--2-x-4-ft', 1691::numeric(12,2)),
  ('eco-premium-white-board--3-x-4-ft', 2384::numeric(12,2)),
  ('eco-premium-white-board--4-x-4-ft', 3144::numeric(12,2)),
  ('eco-premium-white-board--5-x-4-ft', 3888::numeric(12,2)),
  ('eco-premium-white-board--6-x-4-ft', 4642::numeric(12,2)),
  ('eco-premium-white-board--8-x-4-ft', 6183::numeric(12,2)),
  ('eco-premium-magnetic-board--1-x-1-ft', 465::numeric(12,2)),
  ('eco-premium-magnetic-board--1-x-1-5-ft', 573::numeric(12,2)),
  ('eco-premium-magnetic-board--1-x-2-ft', 689::numeric(12,2)),
  ('eco-premium-magnetic-board--1-5-x-2-ft', 924::numeric(12,2)),
  ('eco-premium-magnetic-board--2-x-2-ft', 1201::numeric(12,2)),
  ('eco-premium-magnetic-board--1-5-x-3-ft', 1337::numeric(12,2)),
  ('eco-premium-magnetic-board--2-x-3-ft', 1696::numeric(12,2)),
  ('eco-premium-magnetic-board--2-x-4-ft', 2197::numeric(12,2)),
  ('eco-premium-magnetic-board--3-x-4-ft', 3141::numeric(12,2)),
  ('eco-premium-magnetic-board--4-x-4-ft', 4154::numeric(12,2)),
  ('eco-premium-magnetic-board--5-x-4-ft', 5151::numeric(12,2)),
  ('eco-premium-magnetic-board--6-x-4-ft', 6157::numeric(12,2)),
  ('eco-premium-magnetic-board--8-x-4-ft', 8203::numeric(12,2)),
  ('eco-premium-chalk-board--1-x-1-ft', 418::numeric(12,2)),
  ('eco-premium-chalk-board--1-x-1-5-ft', 503::numeric(12,2)),
  ('eco-premium-chalk-board--1-x-2-ft', 589::numeric(12,2)),
  ('eco-premium-chalk-board--1-5-x-2-ft', 782::numeric(12,2)),
  ('eco-premium-chalk-board--2-x-2-ft', 1012::numeric(12,2)),
  ('eco-premium-chalk-board--1-5-x-3-ft', 768::numeric(12,2)),
  ('eco-premium-chalk-board--2-x-3-ft', 1411::numeric(12,2)),
  ('eco-premium-chalk-board--2-x-4-ft', 1820::numeric(12,2)),
  ('eco-premium-chalk-board--3-x-4-ft', 2574::numeric(12,2)),
  ('eco-premium-chalk-board--4-x-4-ft', 3404::numeric(12,2)),
  ('eco-premium-chalk-board--5-x-4-ft', 4204::numeric(12,2)),
  ('eco-premium-chalk-board--6-x-4-ft', 5022::numeric(12,2)),
  ('eco-premium-chalk-board--8-x-4-ft', 6691::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--1-x-1-ft', 465::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--1-x-1-5-ft', 573::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--1-x-2-ft', 689::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--1-5-x-2-ft', 924::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--2-x-2-ft', 1201::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--1-5-x-3-ft', 1337::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--2-x-3-ft', 1696::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--2-x-4-ft', 2197::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--3-x-4-ft', 3141::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--4-x-4-ft', 4154::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--5-x-4-ft', 5151::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--6-x-4-ft', 6157::numeric(12,2)),
  ('eco-premium-magnetic-chalk-board--8-x-4-ft', 8203::numeric(12,2)),
  ('eco-premium-both-side-board--1-x-1-ft', 413::numeric(12,2)),
  ('eco-premium-both-side-board--1-x-1-5-ft', 496::numeric(12,2)),
  ('eco-premium-both-side-board--1-x-2-ft', 623::numeric(12,2)),
  ('eco-premium-both-side-board--1-5-x-2-ft', 767::numeric(12,2)),
  ('eco-premium-both-side-board--2-x-2-ft', 991::numeric(12,2)),
  ('eco-premium-both-side-board--1-5-x-3-ft', 1097::numeric(12,2)),
  ('eco-premium-both-side-board--2-x-3-ft', 1382::numeric(12,2)),
  ('eco-premium-both-side-board--2-x-4-ft', 1778::numeric(12,2)),
  ('eco-premium-both-side-board--3-x-4-ft', 2513::numeric(12,2)),
  ('eco-premium-both-side-board--4-x-4-ft', 3869::numeric(12,2)),
  ('eco-premium-both-side-board--5-x-4-ft', 3599::numeric(12,2)),
  ('eco-premium-both-side-board--6-x-4-ft', 4902::numeric(12,2)),
  ('eco-premium-both-side-board--8-x-4-ft', 6530::numeric(12,2)),
  ('eco-premium-notice-board--1-5-x-2-ft', 752::numeric(12,2)),
  ('eco-premium-notice-board--2-x-2-ft', 972::numeric(12,2)),
  ('eco-premium-notice-board--1-5-x-3-ft', 1076::numeric(12,2)),
  ('eco-premium-notice-board--2-x-3-ft', 1351::numeric(12,2)),
  ('eco-premium-notice-board--2-x-4-ft', 1739::numeric(12,2)),
  ('eco-premium-notice-board--3-x-4-ft', 2454::numeric(12,2)),
  ('eco-premium-notice-board--4-x-4-ft', 3241::numeric(12,2)),
  ('eco-premium-notice-board--5-x-4-ft', 4006::numeric(12,2)),
  ('eco-premium-notice-board--6-x-4-ft', 4781::numeric(12,2)),
  ('eco-premium-notice-board--8-x-4-ft', 6371::numeric(12,2)),
  ('deluxe-standard-white-board--3-x-4-ft', 2426::numeric(12,2)),
  ('deluxe-standard-white-board--4-x-4-ft', 3194::numeric(12,2)),
  ('deluxe-standard-white-board--5-x-4-ft', 3928::numeric(12,2)),
  ('deluxe-standard-white-board--6-x-4-ft', 4681::numeric(12,2)),
  ('deluxe-standard-white-board--8-x-4-ft', 6221::numeric(12,2)),
  ('deluxe-standard-magnetic-board--3-x-4-ft', 3204::numeric(12,2)),
  ('deluxe-standard-magnetic-board--4-x-4-ft', 4233::numeric(12,2)),
  ('deluxe-standard-magnetic-board--5-x-4-ft', 5225::numeric(12,2)),
  ('deluxe-standard-magnetic-board--6-x-4-ft', 6237::numeric(12,2)),
  ('deluxe-standard-magnetic-board--8-x-4-ft', 8295::numeric(12,2)),
  ('deluxe-standard-ceramic-board--3-x-4-ft', 4967::numeric(12,2)),
  ('deluxe-standard-ceramic-board--4-x-4-ft', 6584::numeric(12,2)),
  ('deluxe-standard-ceramic-board--5-x-4-ft', 8166::numeric(12,2)),
  ('deluxe-standard-ceramic-board--6-x-4-ft', 9762::numeric(12,2)),
  ('deluxe-standard-ceramic-board--8-x-4-ft', 12997::numeric(12,2)),
  ('deluxe-standard-chalk-board--3-x-4-ft', 2443::numeric(12,2)),
  ('deluxe-standard-chalk-board--4-x-4-ft', 3233::numeric(12,2)),
  ('deluxe-standard-chalk-board--5-x-4-ft', 3959::numeric(12,2)),
  ('deluxe-standard-chalk-board--6-x-4-ft', 4716::numeric(12,2)),
  ('deluxe-standard-chalk-board--8-x-4-ft', 6268::numeric(12,2)),
  ('deluxe-standard-magnetic-chalk-board--3-x-4-ft', 3204::numeric(12,2)),
  ('deluxe-standard-magnetic-chalk-board--4-x-4-ft', 4233::numeric(12,2)),
  ('deluxe-standard-magnetic-chalk-board--5-x-4-ft', 5225::numeric(12,2)),
  ('deluxe-standard-magnetic-chalk-board--6-x-4-ft', 6237::numeric(12,2)),
  ('deluxe-standard-magnetic-chalk-board--8-x-4-ft', 8295::numeric(12,2)),
  ('deluxe-standard-ceramic-chalk-board--3-x-4-ft', 4967::numeric(12,2)),
  ('deluxe-standard-ceramic-chalk-board--4-x-4-ft', 6584::numeric(12,2)),
  ('deluxe-standard-ceramic-chalk-board--5-x-4-ft', 8166::numeric(12,2)),
  ('deluxe-standard-ceramic-chalk-board--6-x-4-ft', 9762::numeric(12,2)),
  ('deluxe-standard-ceramic-chalk-board--8-x-4-ft', 12997::numeric(12,2)),
  ('deluxe-standard-notice-board--3-x-4-ft', 2490::numeric(12,2)),
  ('deluxe-standard-notice-board--4-x-4-ft', 3269::numeric(12,2)),
  ('deluxe-standard-notice-board--5-x-4-ft', 4031::numeric(12,2)),
  ('deluxe-standard-notice-board--6-x-4-ft', 4805::numeric(12,2)),
  ('deluxe-standard-notice-board--8-x-4-ft', 6386::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-double-door--3-x-4-ft', 5723::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-double-door--4-x-4-ft', 7552::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-double-door--5-x-4-ft', 9499::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-double-door--6-x-4-ft', 11328::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-single-door--3-x-4-ft', 5723::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-single-door--4-x-4-ft', 7552::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-single-door--5-x-4-ft', 9499::numeric(12,2)),
  ('deluxe-45mm-adc-notice-board-single-door--6-x-4-ft', 11328::numeric(12,2)),
  ('eco-regular-white-board--1-x-1-ft', 389::numeric(12,2)),
  ('eco-regular-white-board--2-x-2-ft', 930::numeric(12,2)),
  ('eco-regular-white-board--2-x-3-ft', 1296::numeric(12,2)),
  ('eco-regular-white-board--2-x-4-ft', 1670::numeric(12,2)),
  ('eco-regular-white-board--3-x-4-ft', 2367::numeric(12,2)),
  ('eco-regular-white-board--4-x-4-ft', 3134::numeric(12,2)),
  ('eco-regular-white-board--5-x-4-ft', 3880::numeric(12,2)),
  ('eco-regular-white-board--6-x-4-ft', 4636::numeric(12,2)),
  ('eco-regular-white-board--8-x-4-ft', 6186::numeric(12,2)),
  ('eco-regular-magnetic-board--1-x-1-ft', 450::numeric(12,2)),
  ('eco-regular-magnetic-board--2-x-2-ft', 1166::numeric(12,2)),
  ('eco-regular-magnetic-board--2-x-3-ft', 1651::numeric(12,2)),
  ('eco-regular-magnetic-board--2-x-4-ft', 2143::numeric(12,2)),
  ('eco-regular-magnetic-board--3-x-4-ft', 3074::numeric(12,2)),
  ('eco-regular-magnetic-board--4-x-4-ft', 4079::numeric(12,2)),
  ('eco-regular-magnetic-board--5-x-4-ft', 5057::numeric(12,2)),
  ('eco-regular-magnetic-board--6-x-4-ft', 6051::numeric(12,2)),
  ('eco-regular-magnetic-board--8-x-4-ft', 8071::numeric(12,2)),
  ('eco-regular-chalk-board--1-x-1-ft', 392::numeric(12,2)),
  ('eco-regular-chalk-board--2-x-2-ft', 937::numeric(12,2)),
  ('eco-regular-chalk-board--2-x-3-ft', 1306::numeric(12,2)),
  ('eco-regular-chalk-board--2-x-4-ft', 1683::numeric(12,2)),
  ('eco-regular-chalk-board--3-x-4-ft', 2384::numeric(12,2)),
  ('eco-regular-chalk-board--4-x-4-ft', 3252::numeric(12,2)),
  ('eco-regular-chalk-board--5-x-4-ft', 3908::numeric(12,2)),
  ('eco-regular-chalk-board--6-x-4-ft', 4672::numeric(12,2)),
  ('eco-regular-chalk-board--8-x-4-ft', 6233::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--1-x-1-ft', 450::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--2-x-2-ft', 1166::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--2-x-3-ft', 1651::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--2-x-4-ft', 2143::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--3-x-4-ft', 3074::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--4-x-4-ft', 4079::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--5-x-4-ft', 5057::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--6-x-4-ft', 6051::numeric(12,2)),
  ('eco-regular-magnetic-chalk-board--8-x-4-ft', 8071::numeric(12,2)),
  ('eco-regular-notice-board--2-x-2-ft', 927::numeric(12,2)),
  ('eco-regular-notice-board--2-x-3-ft', 1292::numeric(12,2)),
  ('eco-regular-notice-board--2-x-4-ft', 1664::numeric(12,2)),
  ('eco-regular-notice-board--3-x-4-ft', 2360::numeric(12,2)),
  ('eco-regular-notice-board--4-x-4-ft', 3115::numeric(12,2)),
  ('eco-regular-notice-board--5-x-4-ft', 3863::numeric(12,2)),
  ('eco-regular-notice-board--6-x-4-ft', 4619::numeric(12,2)),
  ('eco-regular-notice-board--8-x-4-ft', 6162::numeric(12,2)),
  ('eco-adc-notice-board-single-door--2-x-3-ft', 2183::numeric(12,2)),
  ('eco-adc-notice-board-single-door--2-x-4-ft', 2891::numeric(12,2)),
  ('eco-adc-notice-board-single-door--3-x-4-ft', 4307::numeric(12,2)),
  ('eco-adc-notice-board-single-door--4-x-4-ft', 5664::numeric(12,2)),
  ('eco-adc-notice-board-single-door--5-x-4-ft', 7139::numeric(12,2)),
  ('eco-adc-notice-board-single-door--6-x-4-ft', 8496::numeric(12,2))
)
update public.product_variants pv
set
  price_mode = 'fixed',
  price_inr = pu.price_inr,
  compare_at_inr = null,
  available = true
from price_updates pu
where pv.external_ref = pu.external_ref;

-- 5. Ensure extra sizes not in Sheet1 remain on_request with cleared compare_at_inr
update public.product_variants pv
set
  price_mode = 'on_request',
  price_inr = null,
  compare_at_inr = null
where pv.external_ref in (
  'deluxe-45mm-adc-notice-board-double-door--8-x-4-ft',
  'deluxe-45mm-adc-notice-board-single-door--8-x-4-ft',
  'eco-regular-notice-board--1-x-1-ft',
  'eco-adc-notice-board-single-door--1-x-1-ft',
  'eco-adc-notice-board-single-door--2-x-2-ft',
  'eco-adc-notice-board-single-door--8-x-4-ft'
);
