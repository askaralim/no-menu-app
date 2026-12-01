-- Run after the additive migration on a populated local / staging database.
-- A single snapshot keeps counts stable across the old and new projections.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

DO $$
DECLARE
  sample record;
  detail jsonb;
  item jsonb;
  expected_count bigint;
  found boolean := false;
BEGIN
  FOR sample IN
    SELECT id, canonical_name, canonical_name_en FROM public.drink_companies
    WHERE status = 'active' ORDER BY id LIMIT 30
  LOOP
    found := true;
    detail := public.get_mini_brewery_by_id_canonical(sample.id)->'brewery';
    IF detail->>'name_zh' IS DISTINCT FROM sample.canonical_name
      OR detail->>'name_en' IS DISTINCT FROM sample.canonical_name_en THEN
      RAISE EXCEPTION 'Company detail did not use canonical names for %', sample.id;
    END IF;
  END LOOP;
  IF NOT found THEN RAISE EXCEPTION 'Test requires at least one active brewery'; END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(
    public.list_mini_breweries_v2_canonical('Shanghai', 0)->'results'
  ) LOOP
    IF item#>>'{brewery_ref,id}' IS NULL THEN CONTINUE; END IF;
    SELECT count(DISTINCT c.key) INTO expected_count
    FROM nomenu_mini.catalog c
    JOIN public.drink_products dp ON dp.id = c.product_id
    JOIN nomenu_mini.listings l ON l.product_id = dp.id
    WHERE dp.company_id = (item#>>'{brewery_ref,id}')::uuid
      AND lower(trim(l.city)) = 'shanghai' AND l.public_status IN ('new','available','low');
    IF expected_count <> (item->>'product_count')::bigint THEN
      RAISE EXCEPTION 'Brewery count differs from distinct public products: %', item;
    END IF;
    detail := public.get_mini_brewery_by_id_canonical((item#>>'{brewery_ref,id}')::uuid)->'brewery';
    IF detail->>'name_zh' IS DISTINCT FROM item->>'display_name' THEN
      RAISE EXCEPTION 'List and detail disagree: %', item;
    END IF;
  END LOOP;

  IF has_function_privilege('anon', 'public.get_owner_taplist_payload_canonical(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.search_drink_products_canonical(text)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.search_export_snapshot_v1_canonical()', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.intelligence_catalog_snapshot_canonical()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Private brewery read is exposed';
  END IF;
END $$;
ROLLBACK;
