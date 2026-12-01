DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id='4eb9eda2-672a-4746-9ac3-3ef0d202b977' AND slug='gx-lz-xinxi' AND status='active' AND is_public_visible) THEN
    RAISE EXCEPTION 'Tenant binding or visibility changed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_qr_links WHERE (qr_code='6XAUSNXS' OR (tenant_id='4eb9eda2-672a-4746-9ac3-3ef0d202b977' AND placement='venue' AND enabled)) AND ROW(qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url) IS DISTINCT FROM ROW('6XAUSNXS','4eb9eda2-672a-4746-9ac3-3ef0d202b977'::uuid,'gx-lz-xinxi','venue',1,true,'信心酒馆','4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/no-menu-qr-gx-lz-xinxi-6XAUSNXS.png','https://img.nomenuapp.com/prod/tenants/4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/no-menu-qr-gx-lz-xinxi-6XAUSNXS.png','https://img.nomenuapp.com/prod/tenants/4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/weapp/release/no-menu-weapp-v1-6XAUSNXS.jpg')) THEN
    RAISE EXCEPTION 'Venue QR binding conflict';
  END IF;
  INSERT INTO public.tenant_qr_links (qr_code,tenant_id,tenant_slug,placement,version,enabled,label,image_path,image_url,mini_program_code_url)
  VALUES ('6XAUSNXS','4eb9eda2-672a-4746-9ac3-3ef0d202b977'::uuid,'gx-lz-xinxi','venue',1,true,'信心酒馆','4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/no-menu-qr-gx-lz-xinxi-6XAUSNXS.png','https://img.nomenuapp.com/prod/tenants/4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/no-menu-qr-gx-lz-xinxi-6XAUSNXS.png','https://img.nomenuapp.com/prod/tenants/4eb9eda2-672a-4746-9ac3-3ef0d202b977/qr/weapp/release/no-menu-weapp-v1-6XAUSNXS.jpg') ON CONFLICT (qr_code) DO NOTHING;
END;
$$;
