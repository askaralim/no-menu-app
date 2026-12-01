DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4' AND slug='zj-nb-kaobei-jinyulu' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='VD2UURV2' OR (tenant_id='da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('VD2UURV2','da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4'::uuid,'zj-nb-kaobei-jinyulu','venue',1,true,'靠杯 Taproom · 锦寓路','da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/no-menu-qr-zj-nb-kaobei-jinyulu-VD2UURV2.png','https://img.nomenuapp.com/prod/tenants/da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/no-menu-qr-zj-nb-kaobei-jinyulu-VD2UURV2.png','https://img.nomenuapp.com/prod/tenants/da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/weapp/release/no-menu-weapp-v1-VD2UURV2.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('VD2UURV2','da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4'::uuid,'zj-nb-kaobei-jinyulu','venue',1,true,'靠杯 Taproom · 锦寓路','da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/no-menu-qr-zj-nb-kaobei-jinyulu-VD2UURV2.png','https://img.nomenuapp.com/prod/tenants/da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/no-menu-qr-zj-nb-kaobei-jinyulu-VD2UURV2.png','https://img.nomenuapp.com/prod/tenants/da2a0ad2-22fd-47f9-8ba9-84ed0cba2cc4/qr/weapp/release/no-menu-weapp-v1-VD2UURV2.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
