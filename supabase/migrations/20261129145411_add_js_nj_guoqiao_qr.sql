DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='73a3273a-6659-4b52-b6f0-0595fa24dcb9' AND slug='js-nj-guoqiao' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='GCSGHSS5' OR (tenant_id='73a3273a-6659-4b52-b6f0-0595fa24dcb9' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('GCSGHSS5','73a3273a-6659-4b52-b6f0-0595fa24dcb9'::uuid,'js-nj-guoqiao','venue',1,true,'过桥精酿酒馆','73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/no-menu-qr-js-nj-guoqiao-GCSGHSS5.png','https://img.nomenuapp.com/prod/tenants/73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/no-menu-qr-js-nj-guoqiao-GCSGHSS5.png','https://img.nomenuapp.com/prod/tenants/73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/weapp/release/no-menu-weapp-v1-GCSGHSS5.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('GCSGHSS5','73a3273a-6659-4b52-b6f0-0595fa24dcb9'::uuid,'js-nj-guoqiao','venue',1,true,'过桥精酿酒馆','73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/no-menu-qr-js-nj-guoqiao-GCSGHSS5.png','https://img.nomenuapp.com/prod/tenants/73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/no-menu-qr-js-nj-guoqiao-GCSGHSS5.png','https://img.nomenuapp.com/prod/tenants/73a3273a-6659-4b52-b6f0-0595fa24dcb9/qr/weapp/release/no-menu-weapp-v1-GCSGHSS5.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
