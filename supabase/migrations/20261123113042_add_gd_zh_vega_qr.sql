-- Register the permanent venue QR and release mini-program code for VEGA TAPROOM.
DO $$
DECLARE v_existing public.tenant_qr_links%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tenants t
    WHERE t.id = '3fb6f076-6da5-4ceb-b358-c8a597b11e2c'::uuid
      AND t.slug = 'gd-zh-vega'
  ) THEN
    RAISE EXCEPTION 'tenant gd-zh-vega was not found with the expected id';
  END IF;

  SELECT * INTO v_existing
  FROM public.tenant_qr_links q
  WHERE q.qr_code = 'R2CW3HSL'
     OR (
       q.tenant_id = '3fb6f076-6da5-4ceb-b358-c8a597b11e2c'::uuid
       AND q.placement = 'venue'
       AND q.enabled
     )
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.qr_code = 'R2CW3HSL'
       AND v_existing.tenant_id = '3fb6f076-6da5-4ceb-b358-c8a597b11e2c'::uuid
       AND v_existing.tenant_slug = 'gd-zh-vega'
       AND v_existing.placement = 'venue'
       AND v_existing.version = 1
       AND v_existing.image_path = '3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/no-menu-qr-gd-zh-vega-R2CW3HSL.png'
       AND v_existing.image_url = 'https://img.nomenuapp.com/prod/tenants/3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/no-menu-qr-gd-zh-vega-R2CW3HSL.png'
       AND v_existing.mini_program_code_url = 'https://img.nomenuapp.com/prod/tenants/3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/weapp/release/no-menu-weapp-v1-R2CW3HSL.jpg'
       AND v_existing.enabled THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'tenant gd-zh-vega QR registration conflicts with an existing permanent code';
  END IF;

  INSERT INTO public.tenant_qr_links (
    qr_code, tenant_id, tenant_slug, placement, version, enabled, label,
    image_path, image_url, mini_program_code_url
  ) VALUES (
    'R2CW3HSL',
    '3fb6f076-6da5-4ceb-b358-c8a597b11e2c'::uuid,
    'gd-zh-vega',
    'venue',
    1,
    true,
    'VEGA TAPROOM',
    '3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/no-menu-qr-gd-zh-vega-R2CW3HSL.png',
    'https://img.nomenuapp.com/prod/tenants/3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/no-menu-qr-gd-zh-vega-R2CW3HSL.png',
    'https://img.nomenuapp.com/prod/tenants/3fb6f076-6da5-4ceb-b358-c8a597b11e2c/qr/weapp/release/no-menu-weapp-v1-R2CW3HSL.jpg'
  );
END;
$$;
