-- Run in an empty local PostgreSQL database with the Supabase roles present.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/search_export_snapshot_v1.sql
BEGIN;

DO $$ BEGIN
  IF to_regclass('public.drinks') IS NOT NULL THEN
    RAISE EXCEPTION 'Use an empty local test database';
  END IF;
END $$;

CREATE SCHEMA nomenu_i18n;
CREATE TABLE nomenu_i18n.style_localization_v12(raw_style text, style_key text, consumer_delivery_tier text, display_en text);
CREATE TABLE public.taplist_public_cities(city text PRIMARY KEY, city_code text, is_enabled boolean, label text, label_en text, timezone text, sort_order integer);
CREATE TABLE public.tenants(id uuid PRIMARY KEY, city text, slug text, name text, display_name text,
  display_name_en text, district text, district_en text, address text, address_en text, cover_image_url text,
  last_menu_updated_at timestamptz, status text, is_public_visible boolean);
CREATE TABLE public.categories(id uuid PRIMARY KEY, tenant_id uuid, enabled boolean, is_public_visible boolean);
CREATE TABLE public.drinks(id uuid PRIMARY KEY, tenant_id uuid, category_id uuid, product_id uuid, name text,
  image_url text, brand_name text, enabled boolean, is_public_visible boolean, public_sort_order integer, public_status text);
CREATE TABLE public.drink_products(id uuid PRIMARY KEY, status text, name text, name_en text, aliases text[],
  image_url text, brewery text, brand_name text, beer_style text, beer_style_en text, beer_style_en_status text,
  abv numeric, company_id uuid);
CREATE TABLE public.drink_companies(id uuid PRIMARY KEY, status text, display_name text, canonical_name text,
  canonical_name_en text, logo_url text);
CREATE TABLE public.drink_company_aliases(id uuid PRIMARY KEY, company_id uuid, alias text);
CREATE TABLE public.drink_beer_profiles(drink_id uuid, tenant_id uuid, brewery text, beer_style text, abv numeric);

\ir ../migrations/20261122082338_search_export_snapshot_v1.sql

DO $$
DECLARE
  item_id uuid := gen_random_uuid();
  other_item uuid := gen_random_uuid();
  hidden_only_item uuid := gen_random_uuid();
  sold_out_only_item uuid := gen_random_uuid();
  ids uuid[] := ARRAY[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  slots uuid[] := ARRAY[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  snapshot jsonb;
  shanghai jsonb;
  beijing jsonb;
  beijing_product_ids uuid[];
BEGIN
  INSERT INTO public.taplist_public_cities VALUES
    ('Shanghai', 'shanghai', true, '上海', 'Shanghai', 'Asia/Shanghai', 1),
    ('Beijing', 'beijing', true, '北京', 'Beijing', 'Asia/Shanghai', 2);
  INSERT INTO nomenu_i18n.style_localization_v12 VALUES ('浑浊IPA', 'ipa.hazy', 'localized_display', 'Hazy IPA');
  INSERT INTO public.drink_products(id, status, name, beer_style) VALUES
    (item_id, 'active', '共享酒款', '浑浊IPA'),
    (other_item, 'active', '仅北京在售', '浑浊IPA'),
    (hidden_only_item, 'active', '仅隐藏门店供应', '浑浊IPA'),
    (sold_out_only_item, 'active', '仅有售罄记录', '浑浊IPA');
  FOR i IN 1..5 LOOP
    INSERT INTO public.tenants(id, city, slug, name, status, is_public_visible)
      VALUES (ids[i], CASE WHEN i = 3 THEN 'Beijing' ELSE 'Shanghai' END, 'venue-' || i, 'Venue ' || i, 'active', i <> 4);
    INSERT INTO public.categories VALUES (slots[i], ids[i], true, true);
  END LOOP;
  INSERT INTO public.drinks(id, tenant_id, category_id, product_id, enabled, is_public_visible, public_sort_order, public_status)
  VALUES
    (gen_random_uuid(), ids[1], slots[1], item_id, true, true, 1, 'new'),
    (gen_random_uuid(), ids[1], slots[1], item_id, true, true, 2, 'available'),
    (gen_random_uuid(), ids[2], slots[2], item_id, true, true, 1, 'low'),
    (gen_random_uuid(), ids[3], slots[3], item_id, true, true, 1, 'available'),
    (gen_random_uuid(), ids[3], slots[3], other_item, true, true, 2, 'available'),
    (gen_random_uuid(), ids[4], slots[4], item_id, true, true, 1, 'available'),
    (gen_random_uuid(), ids[5], slots[5], item_id, true, true, 1, 'sold_out'),
    (gen_random_uuid(), ids[4], slots[4], hidden_only_item, true, true, 2, 'available'),
    (gen_random_uuid(), ids[5], slots[5], sold_out_only_item, true, true, 2, 'sold_out');

  snapshot := public.search_export_snapshot_v1();
  SELECT jsonb_agg(row) INTO shanghai FROM jsonb_array_elements(snapshot->'items') row WHERE row->>'city_code' = 'shanghai';
  SELECT jsonb_agg(row) INTO beijing FROM jsonb_array_elements(snapshot->'items') row WHERE row->>'city_code' = 'beijing';
  SELECT array_agg(id ORDER BY id) INTO beijing_product_ids
  FROM (SELECT (row->>'product_id')::uuid AS id FROM jsonb_array_elements(beijing) row) products;
  IF beijing_product_ids IS DISTINCT FROM ARRAY(SELECT unnest(ARRAY[item_id, other_item]) ORDER BY 1) THEN
    RAISE EXCEPTION 'Beijing must export exactly the two expected products';
  END IF;
  IF EXISTS (
    SELECT FROM jsonb_array_elements(snapshot->'items') row
    WHERE (row->>'product_id')::uuid IN (hidden_only_item, sold_out_only_item)
  ) THEN
    RAISE EXCEPTION 'A product without public eligible listings leaked into the export';
  END IF;
  IF jsonb_array_length(shanghai) IS DISTINCT FROM 1 OR jsonb_array_length(beijing) IS DISTINCT FROM 2
    OR (shanghai->0->>'product_id') IS DISTINCT FROM item_id::text
    OR (shanghai->0->>'style_key') IS DISTINCT FROM 'ipa.hazy'
    OR (shanghai->0->>'venue_count') IS DISTINCT FROM '2'
    OR jsonb_array_length(shanghai->0->'venues') IS DISTINCT FROM 2
    OR NOT ((shanghai->0->'venues') @> jsonb_build_array(jsonb_build_object('id', ids[1]), jsonb_build_object('id', ids[2])))
    OR EXISTS (
      SELECT FROM jsonb_array_elements(beijing) row
      WHERE (row->>'venue_count') IS DISTINCT FROM '1'
        OR (row->'venues'->0->>'id') IS DISTINCT FROM ids[3]::text
    ) THEN
    RAISE EXCEPTION 'Export leaked excluded listings or miscounted venues';
  END IF;
END $$;

ROLLBACK;
