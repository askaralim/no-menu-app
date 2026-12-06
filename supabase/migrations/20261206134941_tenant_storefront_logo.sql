begin;

alter table public.tenants add column logo_url text
  check (logo_url is null or logo_url ~ (
    '^https://img[.]nomenuapp[.]com/prod/tenants/' || id::text ||
    '/logos/[A-Za-z0-9_-]{1,100}[.]jpg$'
  ));

-- Save both changes in one transaction. Existing clients keep using the
-- original profile functions, which leave logo_url untouched.
create function private.save_store_profile_with_logo(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_description text, p_tag_keys text[], p_logo_url text,
  p_city text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.taplist_can_view_tenant(p_tenant_id) is not true then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if p_city is null then
    perform private.pos_save_store_profile(p_tenant_id, p_display_name, p_district,
      p_address, p_cover_image_url, p_description, p_tag_keys);
  else
    perform private.mini_save_store_profile(p_tenant_id, p_display_name, p_district,
      p_address, p_cover_image_url, p_city, p_description, p_tag_keys);
  end if;
  update public.tenants set logo_url = p_logo_url where id = p_tenant_id;
end;
$$;

create function public.save_store_profile_with_logo(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_description text, p_tag_keys text[], p_logo_url text,
  p_city text default null
) returns void language sql security invoker set search_path = '' as $$
  select private.save_store_profile_with_logo(p_tenant_id, p_display_name, p_district,
    p_address, p_cover_image_url, p_description, p_tag_keys, p_logo_url, p_city)
$$;

revoke all on function private.save_store_profile_with_logo(uuid,text,text,text,text,text,text[],text,text),
  public.save_store_profile_with_logo(uuid,text,text,text,text,text,text[],text,text) from public, anon;
grant execute on function private.save_store_profile_with_logo(uuid,text,text,text,text,text,text[],text,text),
  public.save_store_profile_with_logo(uuid,text,text,text,text,text,text[],text,text) to authenticated;
commit;
