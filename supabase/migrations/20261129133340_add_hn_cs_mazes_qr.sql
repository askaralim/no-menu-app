DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='b52b4bd6-d337-4f7b-9d4b-af911366f462' AND slug='hn-cs-mazes' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='VG36B6YY' OR (tenant_id='b52b4bd6-d337-4f7b-9d4b-af911366f462' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('VG36B6YY','b52b4bd6-d337-4f7b-9d4b-af911366f462'::uuid,'hn-cs-mazes','venue',1,true,'Mazes 迷宫','b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/no-menu-qr-hn-cs-mazes-VG36B6YY.png','https://img.nomenuapp.com/prod/tenants/b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/no-menu-qr-hn-cs-mazes-VG36B6YY.png','https://img.nomenuapp.com/prod/tenants/b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/weapp/release/no-menu-weapp-v1-VG36B6YY.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('VG36B6YY','b52b4bd6-d337-4f7b-9d4b-af911366f462'::uuid,'hn-cs-mazes','venue',1,true,'Mazes 迷宫','b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/no-menu-qr-hn-cs-mazes-VG36B6YY.png','https://img.nomenuapp.com/prod/tenants/b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/no-menu-qr-hn-cs-mazes-VG36B6YY.png','https://img.nomenuapp.com/prod/tenants/b52b4bd6-d337-4f7b-9d4b-af911366f462/qr/weapp/release/no-menu-weapp-v1-VG36B6YY.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
