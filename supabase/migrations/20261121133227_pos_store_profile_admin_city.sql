-- POS may edit storefront fields, but city belongs to Web Admin and hours
-- are saved separately via mini_store_hours. Older clients keep their own RPC.
begin;
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.pos_save_store_profile(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_description text, p_tag_keys text[]
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.taplist_can_view_tenant(p_tenant_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  update public.tenants set
    display_name = nullif(trim(p_display_name), ''), district = nullif(trim(p_district), ''),
    address = nullif(trim(p_address), ''), description = nullif(trim(p_description), ''),
    cover_image_url = case when p_cover_image_url is null then cover_image_url else nullif(trim(p_cover_image_url), '') end
  where id = p_tenant_id;
  if not found then raise exception 'Tenant not found'; end if;
  delete from public.tenant_bar_tags where tenant_id = p_tenant_id;
  insert into public.tenant_bar_tags(tenant_id, tag_key)
    select distinct p_tenant_id, trim(k) from unnest(p_tag_keys) k where trim(k) <> '';
end;
$$;

create function public.pos_save_store_profile(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_description text, p_tag_keys text[]
) returns void language sql security invoker set search_path = '' as $$
  select private.pos_save_store_profile(p_tenant_id, p_display_name, p_district, p_address,
    p_cover_image_url, p_description, p_tag_keys)
$$;

revoke all on function private.pos_save_store_profile(uuid,text,text,text,text,text,text[]),
  public.pos_save_store_profile(uuid,text,text,text,text,text,text[]) from public, anon;
grant execute on function private.pos_save_store_profile(uuid,text,text,text,text,text,text[]),
  public.pos_save_store_profile(uuid,text,text,text,text,text,text[]) to authenticated;
commit;
