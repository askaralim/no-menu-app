-- Empty image URLs are valid on drink_products. Allow platform admins to clear
-- a product image; drinks still showing that exact inherited URL are cleared too.
CREATE OR REPLACE FUNCTION public.admin_set_drink_product_image(
  p_product_id uuid,
  p_image_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_image_url text := nullif(trim(p_image_url), '');
  v_old_image_url text;
  v_synced_drinks integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Unauthorized: super_admin role required';
  END IF;

  IF v_image_url IS NOT NULL AND v_image_url !~ (
    '^https://img\.nomenuapp\.com/prod/products/' ||
    p_product_id::text ||
    '/[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$'
  ) THEN
    RAISE EXCEPTION 'Invalid product image URL';
  END IF;

  SELECT image_url
  INTO v_old_image_url
  FROM public.drink_products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  UPDATE public.drink_products
  SET image_url = v_image_url
  WHERE id = p_product_id;

  IF v_old_image_url IS NOT NULL AND v_old_image_url IS DISTINCT FROM v_image_url THEN
    UPDATE public.drinks
    SET image_url = v_image_url
    WHERE product_id = p_product_id
      AND image_url = v_old_image_url;
    GET DIAGNOSTICS v_synced_drinks = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'product_id', p_product_id,
    'image_url', v_image_url,
    'synced_drinks', v_synced_drinks
  );
END;
$$;
