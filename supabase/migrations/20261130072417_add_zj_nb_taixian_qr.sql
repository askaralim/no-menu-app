DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='db927fe3-875c-48ae-9c51-d029a1079742' AND slug='zj-nb-taixian' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='RW7FJZ6X' OR (tenant_id='db927fe3-875c-48ae-9c51-d029a1079742' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('RW7FJZ6X','db927fe3-875c-48ae-9c51-d029a1079742'::uuid,'zj-nb-taixian','venue',1,true,'苔藓 Taproom','db927fe3-875c-48ae-9c51-d029a1079742/qr/no-menu-qr-zj-nb-taixian-RW7FJZ6X.png','https://img.nomenuapp.com/prod/tenants/db927fe3-875c-48ae-9c51-d029a1079742/qr/no-menu-qr-zj-nb-taixian-RW7FJZ6X.png','https://img.nomenuapp.com/prod/tenants/db927fe3-875c-48ae-9c51-d029a1079742/qr/weapp/release/no-menu-weapp-v1-RW7FJZ6X.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('RW7FJZ6X','db927fe3-875c-48ae-9c51-d029a1079742'::uuid,'zj-nb-taixian','venue',1,true,'苔藓 Taproom','db927fe3-875c-48ae-9c51-d029a1079742/qr/no-menu-qr-zj-nb-taixian-RW7FJZ6X.png','https://img.nomenuapp.com/prod/tenants/db927fe3-875c-48ae-9c51-d029a1079742/qr/no-menu-qr-zj-nb-taixian-RW7FJZ6X.png','https://img.nomenuapp.com/prod/tenants/db927fe3-875c-48ae-9c51-d029a1079742/qr/weapp/release/no-menu-weapp-v1-RW7FJZ6X.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
