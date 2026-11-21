-- The legacy storefront RPC still serves older clients. These merchant paths
-- keep basic profile writes independent from the structured weekly schedule.
begin;

create schema if not exists private;
grant usage on schema private to authenticated;

create function private.mini_store_hours(p_tenant_id uuid, p_periods jsonb, p_expected jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_periods jsonb;
begin
  if auth.uid() is null or not public.taplist_can_view_tenant(p_tenant_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if p_periods is not null then
    if jsonb_typeof(p_periods) <> 'array' or jsonb_typeof(p_expected) is distinct from 'array' then
      raise exception 'Invalid weekly schedule';
    end if;
    perform 1 from public.tenants where id = p_tenant_id for update;
    if not found then raise exception 'Tenant not found'; end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'iso_day_of_week', iso_day_of_week, 'opens_at', opens_at,
    'closes_at', closes_at, 'closes_next_day', closes_next_day
  ) order by iso_day_of_week, opens_at, closes_at, closes_next_day), '[]'::jsonb)
  into current_periods from public.tenant_opening_periods where tenant_id = p_tenant_id;

  if p_periods is null then return current_periods; end if;
  if current_periods = p_periods then return current_periods; end if;
  if current_periods <> p_expected then raise exception 'SCHEDULE_CHANGED'; end if;

  delete from public.tenant_opening_periods where tenant_id = p_tenant_id;
  insert into public.tenant_opening_periods(tenant_id, iso_day_of_week, opens_at, closes_at, closes_next_day)
    select p_tenant_id, r.iso_day_of_week, r.opens_at, r.closes_at, r.closes_next_day
    from jsonb_to_recordset(p_periods) as r(iso_day_of_week smallint, opens_at time, closes_at time, closes_next_day boolean);
  -- Run the existing overlap trigger here, while it can see every period even
  -- for staff whose direct SELECT policy is narrower than the storefront RPC.
  set constraints public.trg_validate_tenant_opening_periods immediate;
  set constraints public.trg_validate_tenant_opening_periods deferred;
  return p_periods;
end;
$$;

create function public.mini_store_hours(p_tenant_id uuid, p_periods jsonb default null, p_expected jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.mini_store_hours(p_tenant_id, p_periods, p_expected)
$$;

create function private.mini_save_store_profile(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_city text, p_description text, p_tag_keys text[]
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.taplist_can_view_tenant(p_tenant_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  update public.tenants set
    display_name = nullif(trim(p_display_name), ''), district = nullif(trim(p_district), ''),
    address = nullif(trim(p_address), ''), description = nullif(trim(p_description), ''),
    city = public.taplist_canonical_city_key(coalesce(nullif(trim(p_city), ''), 'Shanghai')),
    cover_image_url = case when p_cover_image_url is null then cover_image_url else nullif(trim(p_cover_image_url), '') end
  where id = p_tenant_id;
  if not found then raise exception 'Tenant not found'; end if;
  delete from public.tenant_bar_tags where tenant_id = p_tenant_id;
  insert into public.tenant_bar_tags(tenant_id, tag_key)
    select distinct p_tenant_id, trim(k) from unnest(p_tag_keys) k where trim(k) <> '';
end;
$$;

create function public.mini_save_store_profile(
  p_tenant_id uuid, p_display_name text, p_district text, p_address text,
  p_cover_image_url text, p_city text, p_description text, p_tag_keys text[]
) returns void language sql security invoker set search_path = '' as $$
  select private.mini_save_store_profile(p_tenant_id, p_display_name, p_district, p_address,
    p_cover_image_url, p_city, p_description, p_tag_keys)
$$;

revoke all on function private.mini_store_hours(uuid,jsonb,jsonb), public.mini_store_hours(uuid,jsonb,jsonb),
  private.mini_save_store_profile(uuid,text,text,text,text,text,text,text[]),
  public.mini_save_store_profile(uuid,text,text,text,text,text,text,text[]) from public, anon;
grant execute on function private.mini_store_hours(uuid,jsonb,jsonb), public.mini_store_hours(uuid,jsonb,jsonb),
  private.mini_save_store_profile(uuid,text,text,text,text,text,text,text[]),
  public.mini_save_store_profile(uuid,text,text,text,text,text,text,text[]) to authenticated;
commit;
