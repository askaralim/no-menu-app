-- Additive read contracts. Previous clients continue using their original RPCs.

CREATE FUNCTION nomenu_i18n.decorate_public_drink_brewery_canonical(item jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT item || jsonb_build_object(
    'beer', CASE
      WHEN item->'beer' IS NULL OR item->'beer' = 'null'::jsonb THEN item->'beer'
      ELSE item->'beer' || jsonb_build_object(
        'brewery', coalesce(dc.canonical_name, item->'beer'->>'brewery'),
        'brewery_en', coalesce(dc.canonical_name_en, dc.canonical_name, item->'beer'->>'brewery_en'),
        'brewery_ref', nomenu_i18n.brewery_ref(
          dc.id,
          dc.country_code,
          coalesce(dc.canonical_name, item->'beer'->>'brewery'),
          coalesce(dc.canonical_name_en, dc.canonical_name, item->'beer'->>'brewery_en'),
          t.show_brewery_country_flag
        )
      )
    END
  )
  FROM public.drinks d
  JOIN public.tenants t ON t.id = d.tenant_id
  LEFT JOIN public.drink_products dp ON dp.id = d.product_id AND dp.status = 'active'
  LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
  WHERE d.id = nullif(item->>'id', '')::uuid;
$$;
REVOKE ALL ON FUNCTION nomenu_i18n.decorate_public_drink_brewery_canonical(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION nomenu_i18n.decorate_product_brewery_canonical(
  item jsonb,
  p_show_country_flag boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT item || jsonb_build_object(
    'brewery', coalesce(dc.canonical_name, item->>'brewery'),
    'brewery_en', coalesce(dc.canonical_name_en, dc.canonical_name, item->>'brewery_en'),
    'brewery_ref', nomenu_i18n.brewery_ref(
      dc.id,
      dc.country_code,
      coalesce(dc.canonical_name, item->>'brewery'),
      coalesce(dc.canonical_name_en, dc.canonical_name, item->>'brewery_en'),
      p_show_country_flag
    )
  )
  FROM (SELECT nullif(item->>'product_id', '')::uuid AS product_id) source
  LEFT JOIN public.drink_products dp ON dp.id = source.product_id AND dp.status = 'active'
  LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active';
$$;
REVOKE ALL ON FUNCTION nomenu_i18n.decorate_product_brewery_canonical(jsonb, boolean) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.get_public_taplist_drinks_v2_canonical(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_result jsonb := public.get_public_taplist_drinks_i18n(p_tenant_id);
  v_key text;
  v_items jsonb;
BEGIN
  IF coalesce((v_result->>'ok')::boolean, false) IS NOT TRUE THEN RETURN v_result; END IF;
  FOREACH v_key IN ARRAY ARRAY['drinks', 'coming_soon', 'recently_sold_out'] LOOP
    SELECT coalesce(
      jsonb_agg(nomenu_i18n.decorate_public_drink_brewery_canonical(item) ORDER BY ord),
      '[]'::jsonb
    )
    INTO v_items
    FROM jsonb_array_elements(coalesce(v_result->v_key, '[]'::jsonb))
      WITH ORDINALITY AS rows(item, ord);
    v_result := jsonb_set(v_result, ARRAY[v_key], v_items);
  END LOOP;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_public_taplist_drinks_v2_canonical(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_taplist_drinks_v2_canonical(uuid) TO anon, authenticated;

CREATE FUNCTION public.get_public_taplist_drink_v2_canonical(p_slug text, p_drink_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_result jsonb := public.get_public_taplist_drink_i18n(p_slug, p_drink_id);
BEGIN
  IF coalesce((v_result->>'ok')::boolean, false) IS NOT TRUE THEN RETURN v_result; END IF;
  RETURN jsonb_set(
    v_result,
    '{drink}',
    nomenu_i18n.decorate_public_drink_brewery_canonical(v_result->'drink')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_public_taplist_drink_v2_canonical(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_taplist_drink_v2_canonical(text, uuid) TO anon, authenticated;

CREATE FUNCTION public.search_mini_products_v2_canonical(
  p_city text DEFAULT NULL,
  p_query text DEFAULT '',
  p_style text DEFAULT NULL,
  p_brewery text DEFAULT NULL,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_result jsonb := public.search_mini_products_i18n(p_city, p_query, p_style, p_brewery, p_offset);
  v_items jsonb;
BEGIN
  IF coalesce((v_result->>'ok')::boolean, false) IS NOT TRUE THEN RETURN v_result; END IF;
  SELECT coalesce(
    jsonb_agg(nomenu_i18n.decorate_product_brewery_canonical(item, false) ORDER BY ord),
    '[]'::jsonb
  )
  INTO v_items
  FROM jsonb_array_elements(coalesce(v_result->'results', '[]'::jsonb))
    WITH ORDINALITY AS rows(item, ord);
  RETURN jsonb_set(v_result, '{results}', v_items);
END;
$$;
REVOKE ALL ON FUNCTION public.search_mini_products_v2_canonical(text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_mini_products_v2_canonical(text, text, text, text, integer) TO anon, authenticated;

CREATE FUNCTION public.get_mini_product_v2_canonical(
  p_product_id uuid DEFAULT NULL,
  p_drink_id uuid DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_source_slug text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_result jsonb := public.get_mini_product_i18n(p_product_id, p_drink_id, p_city, p_source_slug);
  v_show_flag boolean := false;
BEGIN
  IF coalesce((v_result->>'ok')::boolean, false) IS NOT TRUE THEN RETURN v_result; END IF;
  IF nullif(trim(p_source_slug), '') IS NOT NULL THEN
    SELECT t.show_brewery_country_flag INTO v_show_flag
    FROM public.tenants t
    WHERE t.slug = trim(p_source_slug);
  END IF;
  RETURN jsonb_set(
    v_result,
    '{product}',
    nomenu_i18n.decorate_product_brewery_canonical(v_result->'product', coalesce(v_show_flag, false))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_mini_product_v2_canonical(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_mini_product_v2_canonical(uuid, uuid, text, text) TO anon, authenticated;

CREATE FUNCTION public.get_mini_brewery_by_id_canonical(p_company_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(
    (
      SELECT jsonb_build_object(
        'ok', true,
        'brewery', jsonb_build_object(
          'id', dc.id,
          'name_zh', dc.canonical_name,
          'name_en', dc.canonical_name_en,
          'country', dc.country,
          'country_en', dc.country_en,
          'country_code', dc.country_code,
          'origin_region', dc.origin_region,
          'origin_region_en', dc.origin_region_en,
          'origin_city', dc.origin_city,
          'origin_city_en', dc.origin_city_en,
          'logo_url', dc.logo_url
        )
      )
      FROM public.drink_companies dc
      WHERE dc.id = p_company_id AND dc.status = 'active'
    ),
    jsonb_build_object('ok', false, 'code', 'not_found')
  );
$$;
REVOKE ALL ON FUNCTION public.get_mini_brewery_by_id_canonical(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_mini_brewery_by_id_canonical(uuid) TO anon, authenticated;

CREATE FUNCTION public.search_mini_products_by_brewery_id_v2_canonical(p_company_id uuid, p_city text DEFAULT NULL, p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (
    SELECT public.search_mini_products_by_brewery_id_v2(p_company_id, p_city, p_offset) AS payload
  )
  SELECT jsonb_set(payload, '{results}', coalesce((
    SELECT jsonb_agg(nomenu_i18n.decorate_product_brewery_canonical(item) ORDER BY ord)
    FROM jsonb_array_elements(payload->'results') WITH ORDINALITY rows(item, ord)
  ), '[]'::jsonb)) FROM result
$$;
REVOKE ALL ON FUNCTION public.search_mini_products_by_brewery_id_v2_canonical(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_mini_products_by_brewery_id_v2_canonical(uuid, text, integer) TO anon, authenticated;

CREATE FUNCTION nomenu_i18n.city_brewery_counts(p_city text)
RETURNS TABLE(company_id uuid, brewery text, name_en text, logo_url text, country_code text, product_count bigint, venue_count bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT dc.id, coalesce(dc.canonical_name, min(trim(c.brewery))), dc.canonical_name_en,
         dc.logo_url, dc.country_code, count(DISTINCT c.key), count(DISTINCT l.tenant_id)
  FROM nomenu_mini.catalog c
  JOIN nomenu_mini.listings l ON l.product_id = c.product_id OR l.drink_id = c.drink_id
  LEFT JOIN public.drink_products dp ON dp.id = c.product_id
  LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
  WHERE lower(trim(l.city)) = lower(coalesce(nullif(trim(p_city), ''), 'Shanghai'))
    AND l.public_status IN ('new', 'available', 'low')
    AND (dc.id IS NOT NULL OR nullif(trim(c.brewery), '') IS NOT NULL)
  GROUP BY dc.id, CASE WHEN dc.id IS NULL THEN lower(regexp_replace(trim(c.brewery), '\s+', ' ', 'g')) END
$$;
REVOKE ALL ON FUNCTION nomenu_i18n.city_brewery_counts(text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.list_mini_breweries_v2_canonical(p_city text DEFAULT NULL, p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH page AS (
    SELECT * FROM nomenu_i18n.city_brewery_counts(p_city)
    ORDER BY brewery COLLATE nomenu_mini.zh_pinyin, company_id NULLS LAST, brewery COLLATE "C"
    LIMIT 21 OFFSET greatest(coalesce(p_offset, 0), 0)
  ), shown AS (
    SELECT * FROM page ORDER BY brewery COLLATE nomenu_mini.zh_pinyin, company_id NULLS LAST, brewery COLLATE "C" LIMIT 20
  )
  SELECT jsonb_build_object('ok', true, 'results', coalesce(jsonb_agg(jsonb_build_object(
    'brewery', brewery, 'display_name', brewery, 'name_en', name_en, 'logo_url', logo_url,
    'product_count', product_count,
    'brewery_ref', nomenu_i18n.brewery_ref(company_id, country_code, brewery, name_en, false)
  ) ORDER BY brewery COLLATE nomenu_mini.zh_pinyin, company_id NULLS LAST, brewery COLLATE "C"), '[]'::jsonb),
    'next_offset', CASE WHEN (SELECT count(*) FROM page) > 20 THEN greatest(coalesce(p_offset, 0), 0) + 20 END)
  FROM shown
$$;
REVOKE ALL ON FUNCTION public.list_mini_breweries_v2_canonical(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_mini_breweries_v2_canonical(text, integer) TO anon, authenticated;

CREATE FUNCTION public.get_mini_breweries_v2_canonical(p_city text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH page AS (
    SELECT * FROM nomenu_i18n.city_brewery_counts(p_city)
    ORDER BY product_count DESC, venue_count DESC, brewery, company_id NULLS LAST, brewery COLLATE "C"
    LIMIT 8
  )
  SELECT jsonb_build_object('ok', true, 'results', coalesce(jsonb_agg(jsonb_build_object(
    'brewery', brewery, 'display_name', brewery, 'name_en', name_en, 'logo_url', logo_url,
    'product_count', product_count,
    'brewery_ref', nomenu_i18n.brewery_ref(company_id, country_code, brewery, name_en, false)
  ) ORDER BY product_count DESC, venue_count DESC, brewery, company_id NULLS LAST, brewery COLLATE "C"), '[]'::jsonb))
  FROM page
$$;
REVOKE ALL ON FUNCTION public.get_mini_breweries_v2_canonical(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_mini_breweries_v2_canonical(text) TO anon, authenticated;

CREATE FUNCTION public.search_drink_products_canonical(p_query text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_q text := trim(p_query);
  v_pattern text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('owner', 'staff', 'super_admin')
  ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_q = '' THEN
    RETURN jsonb_build_object('ok', true, 'results', '[]'::jsonb);
  END IF;

  v_pattern := '%' || v_q || '%';

  RETURN jsonb_build_object(
    'ok', true,
    'results', coalesce(
      (
        SELECT jsonb_agg(row_obj ORDER BY name_sort)
        FROM (
          SELECT
            jsonb_build_object(
              'id', dp.id,
              'name', dp.name,
              'name_en', dp.name_en,
              'brewery', coalesce(dc.canonical_name, dp.brewery),
              'company_canonical_name', dc.canonical_name,
              'brand_name', dp.brand_name,
              'beer_style', dp.beer_style,
              'abv', dp.abv,
              'country', dp.country,
              'image_url', dp.image_url
            ) AS row_obj,
            lower(dp.name) AS name_sort
          FROM public.drink_products dp
          LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
          WHERE dp.status = 'active'
            AND (
              dp.name ILIKE v_pattern
              OR coalesce(dp.name_en, '') ILIKE v_pattern
              OR dc.canonical_name ILIKE v_pattern
              OR dc.canonical_name_en ILIKE v_pattern
              OR coalesce(dp.brand_name, '') ILIKE v_pattern
              OR coalesce(dp.brewery, '') ILIKE v_pattern
              OR coalesce(dp.beer_style, '') ILIKE v_pattern
              OR EXISTS (
                SELECT 1
                FROM unnest(dp.aliases) AS alias_item
                WHERE alias_item ILIKE v_pattern
              )
            )
          LIMIT 50
        ) sub
      ),
      '[]'::jsonb
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.search_drink_products_canonical(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_drink_products_canonical(text) TO authenticated;

CREATE FUNCTION public.get_owner_taplist_payload_canonical(p_tenant_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (SELECT public.get_owner_taplist_payload(p_tenant_id) AS payload),
  drinks AS MATERIALIZED (
    SELECT item, ord, item->>'id' AS id, c.canonical_name
    FROM result, jsonb_array_elements(payload->'drinks') WITH ORDINALITY rows(item, ord)
    LEFT JOIN public.drink_products dp ON dp.id = (item->>'product_id')::uuid AND dp.status = 'active'
    LEFT JOIN public.drink_companies c ON c.id = dp.company_id AND c.status = 'active'
  )
  SELECT CASE WHEN NOT (payload ? 'drinks') THEN payload ELSE payload || jsonb_build_object(
    'drinks', coalesce((SELECT jsonb_agg(CASE WHEN canonical_name IS NULL THEN item
      ELSE item || jsonb_build_object('brand_name', canonical_name, 'company_canonical_name', canonical_name) END ORDER BY ord) FROM drinks), '[]'::jsonb),
    'beer_profiles', coalesce((
      SELECT jsonb_agg(CASE WHEN d.canonical_name IS NULL THEN profile
        ELSE profile || jsonb_build_object('brewery', d.canonical_name) END ORDER BY pos)
      FROM jsonb_array_elements(payload->'beer_profiles') WITH ORDINALITY profiles(profile, pos)
      LEFT JOIN drinks d ON d.id = profile->>'drink_id'
    ), '[]'::jsonb)
  ) END FROM result
$$;
REVOKE ALL ON FUNCTION public.get_owner_taplist_payload_canonical(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_owner_taplist_payload_canonical(uuid) TO authenticated;

CREATE FUNCTION public.get_public_display_payload_canonical(p_slug text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (SELECT public.get_public_display_payload(p_slug) AS payload)
  SELECT CASE WHEN NOT (payload ? 'categories') THEN payload ELSE jsonb_set(payload, '{categories}', coalesce((
    SELECT jsonb_agg(jsonb_set(category, '{drinks}', coalesce((
      SELECT jsonb_agg(CASE WHEN dc.id IS NULL THEN item ELSE item || jsonb_build_object(
        'brand_name', dc.canonical_name, 'brand_name_en', coalesce(dc.canonical_name_en, dc.canonical_name)
      ) END ORDER BY drink_ord)
      FROM jsonb_array_elements(category->'drinks') WITH ORDINALITY drinks(item, drink_ord)
      JOIN public.drinks d ON d.id = (item->>'id')::uuid
      LEFT JOIN public.drink_products dp ON dp.id = d.product_id
      LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
    ), '[]'::jsonb)) ORDER BY category_ord)
    FROM jsonb_array_elements(payload->'categories') WITH ORDINALITY categories(category, category_ord)
  ), '[]'::jsonb)) END FROM result
$$;
REVOKE ALL ON FUNCTION public.get_public_display_payload_canonical(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_display_payload_canonical(text) TO anon, authenticated;

CREATE FUNCTION public.admin_list_drink_products_canonical(p_query text DEFAULT NULL, p_review_status text DEFAULT NULL,
  p_status text DEFAULT 'active', p_unlinked_company_only boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (
    SELECT public.admin_list_drink_products(p_query, p_review_status, p_status, p_unlinked_company_only) AS payload
  )
  SELECT jsonb_set(payload, '{products}', coalesce((
    SELECT jsonb_agg(item || jsonb_build_object('company_canonical_name', dc.canonical_name) ORDER BY ord)
    FROM jsonb_array_elements(payload->'products') WITH ORDINALITY rows(item, ord)
    LEFT JOIN public.drink_companies dc ON dc.id = (item->>'company_id')::uuid
  ), '[]'::jsonb))
  FROM result
$$;
REVOKE ALL ON FUNCTION public.admin_list_drink_products_canonical(text, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_drink_products_canonical(text, text, text, boolean) TO authenticated;


-- The existing worker keeps its v1 snapshot. A worker can explicitly opt in to this projection.
CREATE FUNCTION public.search_export_snapshot_v1_canonical()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (SELECT public.search_export_snapshot_v1() AS payload)
  SELECT jsonb_set(payload, '{items}', coalesce((
    SELECT jsonb_agg(CASE WHEN dc.id IS NULL THEN item ELSE item || jsonb_build_object(
      'brewery', dc.canonical_name, 'brewery_en', coalesce(dc.canonical_name_en, dc.canonical_name)
    ) END ORDER BY ord)
    FROM jsonb_array_elements(payload->'items') WITH ORDINALITY rows(item, ord)
    LEFT JOIN public.drink_companies dc ON dc.id = (item->>'brewery_company_id')::uuid
  ), '[]'::jsonb)) FROM result
$$;
REVOKE ALL ON FUNCTION public.search_export_snapshot_v1_canonical() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_export_snapshot_v1_canonical() TO service_role;

CREATE FUNCTION public.get_public_taplist_new_drinks_i18n_canonical(p_city text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (SELECT public.get_public_taplist_new_drinks_i18n(p_city) AS payload)
  SELECT CASE WHEN NOT (payload ? 'results') THEN payload ELSE jsonb_set(payload, '{results}', coalesce((
    SELECT jsonb_agg(CASE WHEN dc.id IS NULL THEN item ELSE item || jsonb_build_object(
      'brewery', dc.canonical_name, 'brewery_en', coalesce(dc.canonical_name_en, dc.canonical_name)
    ) END ORDER BY ord)
    FROM jsonb_array_elements(payload->'results') WITH ORDINALITY rows(item, ord)
    LEFT JOIN public.drinks d ON d.id = (item->>'drink_id')::uuid
    LEFT JOIN public.drink_products dp ON dp.id = d.product_id AND dp.status = 'active'
    LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
  ), '[]'::jsonb)) END FROM result
$$;
REVOKE ALL ON FUNCTION public.get_public_taplist_new_drinks_i18n_canonical(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_taplist_new_drinks_i18n_canonical(text) TO anon, authenticated;

CREATE FUNCTION public.intelligence_catalog_snapshot_canonical()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (SELECT public.intelligence_export_snapshot_v1('catalog') AS payload)
  SELECT jsonb_set(payload, '{active_cycles}', coalesce((
    SELECT jsonb_agg(CASE WHEN dc.id IS NULL THEN item ELSE item || jsonb_build_object(
      'brewery', dc.canonical_name, 'brewery_en', coalesce(dc.canonical_name_en, dc.canonical_name)
    ) END ORDER BY ord)
    FROM jsonb_array_elements(payload->'active_cycles') WITH ORDINALITY rows(item, ord)
    LEFT JOIN public.drink_products dp ON dp.id = (item->>'product_id')::uuid
    LEFT JOIN public.drink_companies dc ON dc.id = dp.company_id AND dc.status = 'active'
  ), '[]'::jsonb)) FROM result
$$;
REVOKE ALL ON FUNCTION public.intelligence_catalog_snapshot_canonical() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.intelligence_catalog_snapshot_canonical() TO service_role;
