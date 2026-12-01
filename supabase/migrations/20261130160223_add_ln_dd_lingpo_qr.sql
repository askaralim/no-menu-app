DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='e3cfc33f-3b27-4ba1-9e92-5d36156efdb2' AND slug='ln-dd-lingpo' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='YSCYAMZM' OR (tenant_id='e3cfc33f-3b27-4ba1-9e92-5d36156efdb2' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('YSCYAMZM','e3cfc33f-3b27-4ba1-9e92-5d36156efdb2'::uuid,'ln-dd-lingpo','venue',1,true,'灵泊酒吧','e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/no-menu-qr-ln-dd-lingpo-YSCYAMZM.png','https://img.nomenuapp.com/prod/tenants/e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/no-menu-qr-ln-dd-lingpo-YSCYAMZM.png','https://img.nomenuapp.com/prod/tenants/e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/weapp/release/no-menu-weapp-v1-YSCYAMZM.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('YSCYAMZM','e3cfc33f-3b27-4ba1-9e92-5d36156efdb2'::uuid,'ln-dd-lingpo','venue',1,true,'灵泊酒吧','e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/no-menu-qr-ln-dd-lingpo-YSCYAMZM.png','https://img.nomenuapp.com/prod/tenants/e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/no-menu-qr-ln-dd-lingpo-YSCYAMZM.png','https://img.nomenuapp.com/prod/tenants/e3cfc33f-3b27-4ba1-9e92-5d36156efdb2/qr/weapp/release/no-menu-weapp-v1-YSCYAMZM.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
