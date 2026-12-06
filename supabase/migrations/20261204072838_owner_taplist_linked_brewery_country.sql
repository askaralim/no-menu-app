-- Add a display-only origin for POS. Keep the editable country value intact.
CREATE FUNCTION public.get_pos_taplist_payload(
  p_tenant_id uuid DEFAULT NULL,
  p_canonical boolean DEFAULT false
)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH result AS MATERIALIZED (
    SELECT CASE WHEN p_canonical THEN public.get_owner_taplist_payload_canonical(p_tenant_id)
                ELSE public.get_owner_taplist_payload(p_tenant_id) END AS payload
  ), linked AS (
    SELECT drink->>'id' AS drink_id,
           coalesce(nullif(trim(c.origin_city), ''), nullif(trim(c.country), '')) AS origin
    FROM result
    CROSS JOIN LATERAL jsonb_array_elements(payload->'drinks') AS drinks(drink)
    JOIN public.drink_products p ON p.id = (drink->>'product_id')::uuid AND p.status = 'active'
    JOIN public.drink_companies c ON c.id = p.company_id AND c.status = 'active'
  )
  SELECT CASE WHEN payload ? 'beer_profiles' THEN jsonb_set(payload, '{beer_profiles}', coalesce((
    SELECT jsonb_agg(CASE WHEN linked.drink_id IS NULL THEN profile
                     ELSE profile || jsonb_build_object('linked_brewery_origin', linked.origin) END ORDER BY pos)
    FROM jsonb_array_elements(payload->'beer_profiles') WITH ORDINALITY profiles(profile, pos)
    LEFT JOIN linked ON linked.drink_id = profile->>'drink_id'
  ), '[]'::jsonb)) ELSE payload END FROM result
$$;
REVOKE ALL ON FUNCTION public.get_pos_taplist_payload(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pos_taplist_payload(uuid, boolean) TO authenticated;
