ALTER TABLE public.tenants
  ADD COLUMN venue_qr_prices_enabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.resolve_public_qr_link(p_qr_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN coalesce(trim(p_qr_code), '') !~ '^[A-Za-z2-7]{8}$' THEN
      jsonb_build_object('ok', false, 'code', 'bad_request')
    ELSE coalesce(
      (
        SELECT jsonb_build_object(
          'ok', true,
          'tenant_id', t.id,
          'tenant_slug', t.slug,
          'qr_code', q.qr_code,
          'placement', q.placement,
          'version', q.version
        ) || CASE WHEN t.venue_qr_prices_enabled AND t.public_price_mode = 'hide' THEN
          jsonb_build_object('venue_qr_prices', coalesce((
            SELECT jsonb_object_agg(prices.drink_id, prices.servings)
            FROM (
              SELECT so.drink_id, jsonb_agg(jsonb_build_object(
                'label', so.label, 'volume_ml', so.volume_ml, 'price', so.price
              ) ORDER BY so.public_sort_order, so.label, so.id) AS servings
              FROM jsonb_array_elements(public.get_public_taplist_drinks(t.id)->'drinks') AS menu(drink)
              JOIN public.drink_serving_options so ON so.drink_id = (menu.drink->>'id')::uuid
              WHERE so.is_active AND so.price > 0
              GROUP BY so.drink_id
            ) prices
          ), '{}'::jsonb))
        ELSE '{}'::jsonb END
        FROM public.tenant_qr_links q
        INNER JOIN public.tenants t ON t.id = q.tenant_id
        WHERE q.qr_code = upper(trim(p_qr_code))
          AND q.enabled = true
          AND q.placement = 'venue'
          AND q.tenant_slug = t.slug
          AND t.status = 'active'
          AND t.is_public_visible = true
        LIMIT 1
      ),
      jsonb_build_object('ok', false, 'code', 'not_found')
    )
  END;
$$;

COMMENT ON FUNCTION public.resolve_public_qr_link(text) IS
  'Resolve an enabled venue code and include current serving prices for opted-in hidden-price venues.';
