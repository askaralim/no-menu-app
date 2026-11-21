-- Register the permanent venue QR and release mini-program code for 展绪精酿.
DO $$
DECLARE v_existing public.tenant_qr_links%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.tenants t
    WHERE t.id = '80853439-83cd-48f3-ba96-7a737e9378c3'::uuid
      AND t.slug = 'ln-jz-zhanxu'
  ) THEN
    RAISE EXCEPTION 'tenant ln-jz-zhanxu was not found with the expected id';
  END IF;

  SELECT * INTO v_existing
  FROM public.tenant_qr_links q
  WHERE q.qr_code = 'UJFTIDG7'
     OR (
       q.tenant_id = '80853439-83cd-48f3-ba96-7a737e9378c3'::uuid
       AND q.placement = 'venue'
       AND q.enabled
     )
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.qr_code = 'UJFTIDG7'
       AND v_existing.tenant_id = '80853439-83cd-48f3-ba96-7a737e9378c3'::uuid
       AND v_existing.tenant_slug = 'ln-jz-zhanxu'
       AND v_existing.placement = 'venue'
       AND v_existing.version = 1
       AND v_existing.image_path = '80853439-83cd-48f3-ba96-7a737e9378c3/qr/no-menu-qr-ln-jz-zhanxu-UJFTIDG7.png'
       AND v_existing.image_url = 'https://img.nomenuapp.com/prod/tenants/80853439-83cd-48f3-ba96-7a737e9378c3/qr/no-menu-qr-ln-jz-zhanxu-UJFTIDG7.png'
       AND v_existing.mini_program_code_url = 'https://img.nomenuapp.com/prod/tenants/80853439-83cd-48f3-ba96-7a737e9378c3/qr/weapp/release/no-menu-weapp-v1-UJFTIDG7.jpg'
       AND v_existing.enabled THEN
      RETURN;
    END IF;

    RAISE EXCEPTION 'tenant ln-jz-zhanxu QR registration conflicts with an existing permanent code';
  END IF;

  INSERT INTO public.tenant_qr_links (
    qr_code,
    tenant_id,
    tenant_slug,
    placement,
    version,
    enabled,
    label,
    image_path,
    image_url,
    mini_program_code_url
  ) VALUES (
    'UJFTIDG7',
    '80853439-83cd-48f3-ba96-7a737e9378c3'::uuid,
    'ln-jz-zhanxu',
    'venue',
    1,
    true,
    '展绪精酿',
    '80853439-83cd-48f3-ba96-7a737e9378c3/qr/no-menu-qr-ln-jz-zhanxu-UJFTIDG7.png',
    'https://img.nomenuapp.com/prod/tenants/80853439-83cd-48f3-ba96-7a737e9378c3/qr/no-menu-qr-ln-jz-zhanxu-UJFTIDG7.png',
    'https://img.nomenuapp.com/prod/tenants/80853439-83cd-48f3-ba96-7a737e9378c3/qr/weapp/release/no-menu-weapp-v1-UJFTIDG7.jpg'
  );
END;
$$;
