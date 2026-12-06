begin;

create table private.merchant_visit_days (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  received_day date not null,
  visits integer not null check (visits >= mini_qr + web_qr),
  mini_qr integer not null check (mini_qr >= 0),
  web_qr integer not null check (web_qr >= 0),
  primary key (tenant_id, received_day)
);
revoke all on private.merchant_visit_days from public, anon, authenticated;
grant usage on schema private to service_role, authenticated;
grant select, insert, delete on private.merchant_visit_days to service_role;

-- Only the ECS timer may replace the retained window. Older days stay archived.
create function public.sync_merchant_visit_days(p_from date, p_until date, p_days jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_from is null or p_until is null or p_from < date '2026-11-22'
     or p_until - p_from not between 0 and 89 or jsonb_typeof(p_days) is distinct from 'array' then
    raise exception 'Invalid merchant visit window';
  end if;
  delete from private.merchant_visit_days where received_day between p_from and p_until;
  insert into private.merchant_visit_days(tenant_id, received_day, visits, mini_qr, web_qr)
    select r.tenant_id, r.received_day, r.visits, r.mini_qr, r.web_qr
    from jsonb_to_recordset(p_days) r(tenant_id uuid, received_day date, visits integer, mini_qr integer, web_qr integer)
    join public.tenants t on t.id = r.tenant_id
    where r.received_day between p_from and p_until;
end;
$$;
revoke all on function public.sync_merchant_visit_days(date,date,jsonb) from public, anon, authenticated;
grant execute on function public.sync_merchant_visit_days(date,date,jsonb) to service_role;

create function private.merchant_store_metrics(p_tenant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  metrics jsonb;
begin
  if auth.uid() is null or not public.taplist_can_view_tenant(p_tenant_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  with totals as (
    select sum(visits) visits, sum(mini_qr) mini_qr, sum(web_qr) web_qr,
      (select count(*) from public.user_bar_follows where tenant_id = p_tenant_id) follows,
      (select count(*) from public.user_drink_venues where tenant_id = p_tenant_id) taps
    from private.merchant_visit_days where tenant_id = p_tenant_id
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'visits', case when visits >= 5 then visits end,
    'follows', case when follows >= 5 then follows end,
    'taps', case when taps >= 5 then taps end,
    'qr', case when mini_qr + web_qr >= 5 then mini_qr + web_qr end,
    'miniQr', case when mini_qr >= 5 then mini_qr end,
    'webQr', case when web_qr >= 5 then web_qr end
  )) into metrics from totals;
  return metrics;
end;
$$;
create function public.merchant_store_metrics(p_tenant_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.merchant_store_metrics(p_tenant_id)
$$;
revoke all on function private.merchant_store_metrics(uuid), public.merchant_store_metrics(uuid) from public, anon;
grant execute on function private.merchant_store_metrics(uuid), public.merchant_store_metrics(uuid) to authenticated;
commit;
