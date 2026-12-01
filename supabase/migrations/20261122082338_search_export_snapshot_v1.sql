-- Backend-only export for the Alibaba Cloud search read model.
-- Supabase remains the source of truth; only public, currently searchable data
-- is exported. Feed lifecycle eligibility is intentionally not reused here.

CREATE OR REPLACE FUNCTION public.search_export_snapshot_v1()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_data jsonb;
  v_counts jsonb;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.taplist_public_cities c
    WHERE c.is_enabled AND c.city_code IS NULL
  ) THEN
    RAISE EXCEPTION 'CITY_MAPPING_INCOMPLETE';
  END IF;

  WITH eligible_listings AS (
    SELECT
      city.city_code,
      city.city AS source_city,
      t.id AS tenant_id,
      t.slug AS tenant_slug,
      coalesce(nullif(trim(t.display_name), ''), t.name) AS tenant_name,
      nullif(trim(t.display_name_en), '') AS tenant_name_en,
      t.district,
      nullif(trim(t.district_en), '') AS district_en,
      t.address,
      nullif(trim(t.address_en), '') AS address_en,
      t.cover_image_url,
      t.last_menu_updated_at,
      d.id AS drink_id,
      d.product_id,
      CASE WHEN d.product_id IS NULL THEN 'drink:' || d.id ELSE 'product:' || d.product_id END AS item_key,
      CASE WHEN d.product_id IS NULL THEN d.name ELSE dp.name END AS item_name,
      CASE WHEN d.product_id IS NULL THEN NULL ELSE nullif(trim(dp.name_en), '') END AS item_name_en,
      CASE WHEN d.product_id IS NULL THEN '{}'::text[] ELSE coalesce(dp.aliases, '{}'::text[]) END AS item_aliases,
      CASE
        WHEN d.product_id IS NULL THEN nullif(trim(d.image_url), '')
        ELSE coalesce(nullif(trim(dp.image_url), ''), nullif(trim(d.image_url), ''))
      END AS image_url,
      coalesce(
        nullif(trim(dc.display_name), ''),
        nullif(trim(dc.canonical_name), ''),
        nullif(trim(dp.brewery), ''),
        nullif(trim(dp.brand_name), ''),
        nullif(trim(bp.brewery), ''),
        nullif(trim(d.brand_name), '')
      ) AS brewery,
      coalesce(
        nullif(trim(dc.canonical_name_en), ''),
        nullif(trim(dp.brewery), ''),
        nullif(trim(dp.brand_name), '')
      ) AS brewery_en,
      dc.id AS brewery_company_id,
      dc.logo_url AS brewery_logo_url,
      CASE
        WHEN dc.id IS NOT NULL THEN 'company:' || dc.id
        ELSE 'name:' || lower(regexp_replace(trim(coalesce(
          nullif(trim(dp.brewery), ''),
          nullif(trim(dp.brand_name), ''),
          nullif(trim(bp.brewery), ''),
          nullif(trim(d.brand_name), '')
        )), '\s+', ' ', 'g'))
      END AS brewery_key,
      CASE
        WHEN dc.id IS NOT NULL THEN dc.id::text
        ELSE coalesce(
          nullif(trim(dp.brewery), ''),
          nullif(trim(dp.brand_name), ''),
          nullif(trim(bp.brewery), ''),
          nullif(trim(d.brand_name), '')
        )
      END AS brewery_route_key,
      CASE
        WHEN dc.id IS NULL THEN '{}'::text[]
        ELSE ARRAY(
          SELECT DISTINCT value
          FROM unnest(
            array_remove(ARRAY[dc.canonical_name, dc.display_name, dc.canonical_name_en], NULL)
            || coalesce((
              SELECT array_agg(a.alias ORDER BY lower(a.alias), a.id)
              FROM public.drink_company_aliases a
              WHERE a.company_id = dc.id
            ), '{}'::text[])
          ) AS names(value)
          WHERE nullif(trim(value), '') IS NOT NULL
        )
      END AS brewery_aliases,
      coalesce(nullif(trim(dp.beer_style), ''), nullif(trim(bp.beer_style), '')) AS beer_style,
      CASE
        WHEN sl.consumer_delivery_tier IN ('localized_display', 'style_key_safe_fallback')
          AND sl.style_key <> 'unknown'
        THEN sl.style_key
      END AS style_key,
      CASE
        WHEN d.product_id IS NOT NULL AND dp.beer_style_en_status = 'approved' THEN dp.beer_style_en
        WHEN sl.consumer_delivery_tier IN ('localized_display', 'style_key_safe_fallback') THEN sl.display_en
      END AS beer_style_en,
      coalesce(dp.abv, bp.abv) AS abv
    FROM public.drinks d
    JOIN public.tenants t ON t.id = d.tenant_id
    JOIN public.categories category
      ON category.id = d.category_id
     AND category.tenant_id = d.tenant_id
    JOIN public.taplist_public_cities city
      ON city.city = t.city
     AND city.is_enabled
     AND city.city_code IS NOT NULL
    LEFT JOIN public.drink_products dp
      ON dp.id = d.product_id
     AND dp.status = 'active'
    LEFT JOIN public.drink_companies dc
      ON dc.id = dp.company_id
     AND dc.status = 'active'
    LEFT JOIN public.drink_beer_profiles bp
      ON bp.drink_id = d.id
     AND bp.tenant_id = d.tenant_id
    LEFT JOIN nomenu_i18n.style_localization_v12 sl
      ON sl.raw_style = coalesce(nullif(trim(dp.beer_style), ''), nullif(trim(bp.beer_style), ''))
    WHERE t.status = 'active'
      AND t.is_public_visible
      AND category.enabled
      AND category.is_public_visible
      AND d.enabled
      AND d.is_public_visible
      AND d.public_sort_order >= 1
      AND d.public_status IN ('new', 'available', 'low')
      AND (d.product_id IS NULL OR dp.id IS NOT NULL)
  ), item_identity AS (
    SELECT DISTINCT ON (city_code, item_key)
      city_code,
      item_key,
      product_id,
      CASE WHEN product_id IS NULL THEN drink_id END AS drink_id,
      item_name,
      item_name_en,
      item_aliases,
      image_url,
      brewery,
      brewery_en,
      brewery_company_id,
      brewery_logo_url,
      brewery_key,
      brewery_route_key,
      brewery_aliases,
      beer_style,
      style_key,
      beer_style_en,
      abv
    FROM eligible_listings
    ORDER BY city_code, item_key, last_menu_updated_at DESC NULLS LAST, tenant_id
  ), item_venues AS (
    SELECT
      city_code,
      item_key,
      tenant_id,
      min(tenant_slug) AS slug,
      min(tenant_name) AS name,
      min(tenant_name_en) AS name_en,
      max(last_menu_updated_at) AS last_menu_updated_at
    FROM eligible_listings
    GROUP BY city_code, item_key, tenant_id
  ), item_rows AS (
    SELECT
      identity.*,
      venue_stats.venue_count,
      venue_stats.last_menu_updated_at,
      venue_stats.venues
    FROM item_identity identity
    JOIN LATERAL (
      SELECT
        count(*)::integer AS venue_count,
        max(v.last_menu_updated_at) AS last_menu_updated_at,
        jsonb_agg(
          jsonb_build_object(
            'id', v.tenant_id,
            'slug', v.slug,
            'name', v.name,
            'name_en', v.name_en
          )
          ORDER BY v.last_menu_updated_at DESC NULLS LAST, lower(v.name), v.tenant_id
        ) AS venues
      FROM item_venues v
      WHERE v.city_code = identity.city_code
        AND v.item_key = identity.item_key
    ) venue_stats ON true
  ), bar_rows AS (
    SELECT
      city.city_code,
      t.id,
      t.slug,
      t.name,
      coalesce(nullif(trim(t.display_name), ''), t.name) AS display_name,
      nullif(trim(t.display_name_en), '') AS display_name_en,
      t.district,
      nullif(trim(t.district_en), '') AS district_en,
      t.address,
      nullif(trim(t.address_en), '') AS address_en,
      t.cover_image_url,
      t.last_menu_updated_at,
      count(DISTINCT listing.item_key)::integer AS active_item_count
    FROM public.tenants t
    JOIN public.taplist_public_cities city
      ON city.city = t.city
     AND city.is_enabled
     AND city.city_code IS NOT NULL
    LEFT JOIN eligible_listings listing
      ON listing.tenant_id = t.id
    WHERE t.status = 'active'
      AND t.is_public_visible
    GROUP BY city.city_code, t.id
  )
  SELECT jsonb_build_object(
    'cities', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'city_code', c.city_code,
        'source_city', c.city,
        'display_name', c.label,
        'display_name_en', c.label_en,
        'timezone', c.timezone
      ) ORDER BY c.sort_order, c.city_code)
      FROM public.taplist_public_cities c
      WHERE c.is_enabled AND c.city_code IS NOT NULL
    ), '[]'::jsonb),
    'bars', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'city_code', b.city_code,
        'id', b.id,
        'slug', b.slug,
        'name', b.name,
        'display_name', b.display_name,
        'display_name_en', b.display_name_en,
        'district', b.district,
        'district_en', b.district_en,
        'address', b.address,
        'address_en', b.address_en,
        'cover_image_url', b.cover_image_url,
        'last_menu_updated_at', b.last_menu_updated_at,
        'active_item_count', b.active_item_count,
        'aliases', array_remove(ARRAY[b.name, b.display_name, b.display_name_en, b.slug], NULL)
      ) ORDER BY b.city_code, lower(b.display_name), b.id)
      FROM bar_rows b
    ), '[]'::jsonb),
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'city_code', i.city_code,
        'key', i.item_key,
        'product_id', i.product_id,
        'drink_id', i.drink_id,
        'name', i.item_name,
        'name_en', i.item_name_en,
        'aliases', i.item_aliases,
        'image_url', i.image_url,
        'brewery', i.brewery,
        'brewery_en', i.brewery_en,
        'brewery_company_id', i.brewery_company_id,
        'brewery_logo_url', i.brewery_logo_url,
        'brewery_key', i.brewery_key,
        'brewery_route_key', i.brewery_route_key,
        'brewery_aliases', i.brewery_aliases,
        'beer_style', i.beer_style,
        'beer_style_en', i.beer_style_en,
        'style_key', i.style_key,
        'abv', i.abv,
        'venue_count', i.venue_count,
        'last_menu_updated_at', i.last_menu_updated_at,
        'venues', i.venues
      ) ORDER BY i.city_code, i.item_key)
      FROM item_rows i
    ), '[]'::jsonb)
  ) INTO v_data;

  SELECT jsonb_object_agg(key, jsonb_array_length(value))
  INTO v_counts
  FROM jsonb_each(v_data);

  RETURN v_data || jsonb_build_object(
    'schema_version', 1,
    'export_id', gen_random_uuid(),
    'scope', 'search',
    'source_as_of', statement_timestamp(),
    'complete', true,
    'counts', v_counts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_export_snapshot_v1()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_export_snapshot_v1()
  TO service_role;
