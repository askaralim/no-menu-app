-- Register the permanent venue QR and release mini-program code for 小麻木酒家.
DO $$
DECLARE v_existing public.tenant_qr_links%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.tenants t
    WHERE t.id = 'ef828555-ab6a-4468-a6cc-6c49bf6a1848'::uuid
      AND t.slug = 'sh-xiaomamu'
  ) THEN
    RAISE EXCEPTION 'tenant sh-xiaomamu was not found with the expected id';
  END IF;

  SELECT * INTO v_existing
  FROM public.tenant_qr_links q
  WHERE q.qr_code = 'ORFVSHMU'
     OR (
       q.tenant_id = 'ef828555-ab6a-4468-a6cc-6c49bf6a1848'::uuid
       AND q.placement = 'venue'
       AND q.enabled
     )
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.qr_code = 'ORFVSHMU'
       AND v_existing.tenant_id = 'ef828555-ab6a-4468-a6cc-6c49bf6a1848'::uuid
       AND v_existing.tenant_slug = 'sh-xiaomamu'
       AND v_existing.placement = 'venue'
       AND v_existing.version = 1
       AND v_existing.image_path = 'ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/no-menu-qr-sh-xiaomamu-ORFVSHMU.png'
       AND v_existing.image_url = 'https://img.nomenuapp.com/prod/tenants/ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/no-menu-qr-sh-xiaomamu-ORFVSHMU.png'
       AND v_existing.mini_program_code_url = 'https://img.nomenuapp.com/prod/tenants/ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/weapp/release/no-menu-weapp-v1-ORFVSHMU.jpg'
       AND v_existing.enabled THEN
      RETURN;
    END IF;

    RAISE EXCEPTION 'tenant sh-xiaomamu QR registration conflicts with an existing permanent code';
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
    'ORFVSHMU',
    'ef828555-ab6a-4468-a6cc-6c49bf6a1848'::uuid,
    'sh-xiaomamu',
    'venue',
    1,
    true,
    '小麻木酒家',
    'ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/no-menu-qr-sh-xiaomamu-ORFVSHMU.png',
    'https://img.nomenuapp.com/prod/tenants/ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/no-menu-qr-sh-xiaomamu-ORFVSHMU.png',
    'https://img.nomenuapp.com/prod/tenants/ef828555-ab6a-4468-a6cc-6c49bf6a1848/qr/weapp/release/no-menu-weapp-v1-ORFVSHMU.jpg'
  );
END;
$$;
